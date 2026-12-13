import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { SupabaseClients } from "../lib/supabase.js";
import { mapSupabaseError, UnauthorizedError } from "../lib/errors.js";
import type { ProfileResponse } from "../types/domain.js";

export function deriveInitial(name: string, rawInitial?: string | null): string {
  const cleanInitial = (rawInitial ?? "").trim().toUpperCase().slice(0, 2);
  if (cleanInitial) return cleanInitial;
  const cleanName = name.trim().toUpperCase();
  return cleanName ? cleanName[0] : "U";
}

function extractBearerToken(headerValue: string | undefined): string | null {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match?.[1]?.trim() || null;
}

export function createAuthMiddleware(clients: SupabaseClients): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) {
        throw new UnauthorizedError(
          "Missing or malformed Authorization Bearer token",
        );
      }

      const { data: authData, error: authError } =
        await clients.anon.auth.getUser(token);

      if (authError || !authData?.user) {
        throw new UnauthorizedError("Invalid or expired access token");
      }

      const authUser = authData.user;
      const userClient = clients.forUser(token);

      let { data: profile, error: profileError } = await userClient
        .from("profiles")
        .select(
          "id, email, name, initial, plan_tier, billing_customer_id, plan_expires_at, created_at, updated_at",
        )
        .eq("id", authUser.id)
        .maybeSingle<ProfileResponse>();

      if (profileError) {
        throw mapSupabaseError(profileError, "Failed to load user profile");
      }

      // Defensive auto-provisioning if user was created before triggers ran
      if (!profile) {
        const metaName =
          typeof authUser.user_metadata?.name === "string"
            ? authUser.user_metadata.name
            : typeof authUser.user_metadata?.full_name === "string"
              ? authUser.user_metadata.full_name
              : authUser.email?.split("@")[0] || "Maya";
        const cleanName = metaName.trim() || "Maya";
        const initial = deriveInitial(cleanName);

        const { data: provisioned, error: provisionError } = await clients.admin
          .from("profiles")
          .upsert(
            {
              id: authUser.id,
              email: authUser.email ?? null,
              name: cleanName,
              initial,
              plan_tier: "free",
            },
            { onConflict: "id" },
          )
          .select(
            "id, email, name, initial, plan_tier, billing_customer_id, plan_expires_at, created_at, updated_at",
          )
          .single<ProfileResponse>();

        if (provisionError || !provisioned) {
          throw mapSupabaseError(
            provisionError,
            "Failed to provision user profile",
          );
        }
        profile = provisioned;
      }

      req.user = {
        id: authUser.id,
        email: authUser.email ?? profile.email ?? null,
      };
      req.profile = profile;
      req.accessToken = token;
      req.supabase = userClient;

      next();
    } catch (err) {
      next(err);
    }
  };
}

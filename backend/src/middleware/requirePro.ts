import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.js";
import type { ProfileResponse } from "../types/domain.js";

export function isActivePro(
  profile: Pick<ProfileResponse, "plan_tier" | "plan_expires_at">,
  nowMs: number = Date.now(),
): boolean {
  if (profile.plan_tier !== "pro") return false;
  if (!profile.plan_expires_at) return true;
  const expiresMs = Date.parse(profile.plan_expires_at);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

/**
 * Entitlement guard middleware — must run after `requireAuth`.
 * Blocks non-Pro (or expired Pro) profiles with HTTP 403 PRO_REQUIRED.
 */
export function requirePro(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.profile) {
    return next(new UnauthorizedError("Authentication required"));
  }

  if (!isActivePro(req.profile)) {
    const expired =
      req.profile.plan_tier === "pro" && Boolean(req.profile.plan_expires_at);

    return next(
      new ForbiddenError(
        expired
          ? "Your Pro subscription has expired. Renew to access this feature."
          : "This feature requires an active AnchorPoint Pro plan.",
        "PRO_REQUIRED",
        {
          requiredTier: "pro",
          currentTier: req.profile.plan_tier,
          expired,
        },
      ),
    );
  }

  next();
}

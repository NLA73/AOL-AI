import { Router, type RequestHandler } from "express";
import type { SupabaseClients } from "../../lib/supabase.js";
import { BadRequestError, UnauthorizedError } from "../../lib/errors.js";
import { validateBody } from "../../middleware/validate.js";
import {
  loginSchema,
  refreshSchema,
  signupSchema,
  type LoginInput,
  type RefreshInput,
  type SignupInput,
} from "./auth.schemas.js";

export function createAuthRouter(
  clients: SupabaseClients,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.post("/signup", validateBody(signupSchema), async (req, res, next) => {
    try {
      const { email, password, name } = req.body as SignupInput;
      const { data, error } = await clients.anon.auth.signUp({
        email,
        password,
        options: name ? { data: { name } } : undefined,
      });

      if (error) {
        throw new BadRequestError(error.message, "AUTH_SIGNUP_FAILED");
      }

      res.status(201).json({
        user: data.user,
        session: data.session,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", validateBody(loginSchema), async (req, res, next) => {
    try {
      const { email, password } = req.body as LoginInput;
      const { data, error } = await clients.anon.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.session) {
        throw new UnauthorizedError(error?.message || "Invalid credentials");
      }

      res.status(200).json({
        user: data.user,
        session: data.session,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/refresh",
    validateBody(refreshSchema),
    async (req, res, next) => {
      try {
        const { refresh_token } = req.body as RefreshInput;
        const { data, error } = await clients.anon.auth.refreshSession({
          refresh_token,
        });

        if (error || !data.session) {
          throw new UnauthorizedError(
            error?.message || "Invalid or expired refresh token",
          );
        }

        res.status(200).json({
          user: data.user,
          session: data.session,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post("/logout", requireAuth, async (req, res, next) => {
    try {
      if (req.accessToken) {
        await clients.admin.auth.admin.signOut(req.accessToken);
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

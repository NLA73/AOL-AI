import { Router, type RequestHandler } from "express";
import { UnauthorizedError } from "../../lib/errors.js";
import { validateBody } from "../../middleware/validate.js";
import { patchMeSchema, type PatchMeInput } from "./profile.schemas.js";
import { updateUserProfile } from "./profile.service.js";

export function createProfileRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.get("/", requireAuth, (req, res, next) => {
    if (!req.profile) {
      return next(new UnauthorizedError());
    }
    res.status(200).json(req.profile);
  });

  router.patch(
    "/",
    requireAuth,
    validateBody(patchMeSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.profile || !req.supabase) {
          throw new UnauthorizedError();
        }
        const updated = await updateUserProfile(
          req.supabase,
          req.user.id,
          req.profile,
          req.body as PatchMeInput,
        );
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

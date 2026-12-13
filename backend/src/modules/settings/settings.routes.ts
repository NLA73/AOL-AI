import { Router, type RequestHandler } from "express";
import { UnauthorizedError } from "../../lib/errors.js";
import { validateBody } from "../../middleware/validate.js";
import {
  patchSettingsSchema,
  putSettingsSchema,
  type PatchSettingsInput,
  type PutSettingsInput,
} from "./settings.schemas.js";
import {
  getUserSettings,
  patchUserSettings,
  replaceUserSettings,
} from "./settings.service.js";

export function createSettingsRouter(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", async (req, res, next) => {
    try {
      if (!req.profile || !req.supabase) throw new UnauthorizedError();
      const settings = await getUserSettings(req.supabase, req.profile);
      res.status(200).json(settings);
    } catch (err) {
      next(err);
    }
  });

  router.put("/", validateBody(putSettingsSchema), async (req, res, next) => {
    try {
      if (!req.profile || !req.supabase) throw new UnauthorizedError();
      const updated = await replaceUserSettings(
        req.supabase,
        req.profile,
        req.body as PutSettingsInput,
      );
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/",
    validateBody(patchSettingsSchema),
    async (req, res, next) => {
      try {
        if (!req.profile || !req.supabase) throw new UnauthorizedError();
        const updated = await patchUserSettings(
          req.supabase,
          req.profile,
          req.body as PatchSettingsInput,
        );
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

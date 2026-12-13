import { Router, type RequestHandler } from "express";
import { UnauthorizedError } from "../../lib/errors.js";
import { requirePro } from "../../middleware/requirePro.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import type { TelemetrySampleInput } from "../../types/domain.js";
import {
  insightsQuerySchema,
  telemetryBatchSchema,
  type InsightsQuery,
} from "./telemetry.schemas.js";
import {
  exportInsightsForUser,
  getInsightsForUser,
  ingestTelemetryBatch,
} from "./telemetry.service.js";

export function createTelemetryRouter(
  requireAuth: RequestHandler,
  telemetryRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post(
    "/batch",
    telemetryRateLimiter,
    requireAuth,
    validateBody(telemetryBatchSchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const result = await ingestTelemetryBatch(
          req.supabase,
          req.user.id,
          req.body as TelemetrySampleInput[],
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createInsightsRouter(requireAuth: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    "/",
    validateQuery(insightsQuerySchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const insights = await getInsightsForUser(
          req.supabase,
          req.user.id,
          res.locals.query as InsightsQuery,
        );
        res.status(200).json(insights);
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * Pro-only raw insights + telemetry export endpoint demonstrating `requirePro`.
   */
  router.get(
    "/export",
    requirePro,
    validateQuery(insightsQuerySchema),
    async (req, res, next) => {
      try {
        if (!req.user || !req.supabase) throw new UnauthorizedError();
        const payload = await exportInsightsForUser(
          req.supabase,
          req.user.id,
          res.locals.query as InsightsQuery,
        );
        res.status(200).json(payload);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

import express, { Router, type RequestHandler } from "express";
import type { AppEnv } from "../../config/env.js";
import type { SupabaseClients } from "../../lib/supabase.js";
import { BadRequestError, UnauthorizedError } from "../../lib/errors.js";
import { isActivePro } from "../../middleware/requirePro.js";
import { billingWebhookSchema } from "./billing.schemas.js";
import {
  processBillingWebhook,
  verifyWebhookSignature,
} from "./billing.service.js";

export function createBillingRouter(requireAuth: RequestHandler): Router {
  const router = Router();

  router.get("/entitlements", requireAuth, (req, res, next) => {
    if (!req.profile) {
      return next(new UnauthorizedError());
    }
    const pro = isActivePro(req.profile);
    res.status(200).json({
      plan_tier: req.profile.plan_tier,
      isPro: pro,
      plan_expires_at: req.profile.plan_expires_at,
      features: {
        cloudSync: true,
        basicInsights: true,
        insightsExport: pro,
        extendedRetention: pro,
      },
    });
  });

  return router;
}

/**
 * Mounted BEFORE express.json() so raw Buffer bytes are available for HMAC verification.
 */
export function createBillingWebhookRouter(
  clients: SupabaseClients,
  config: AppEnv,
): Router {
  const router = Router();

  router.post(
    "/",
    express.raw({ type: "application/json", limit: "256kb" }),
    async (req, res, next) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(
              typeof req.body === "string"
                ? req.body
                : JSON.stringify(req.body ?? {}),
              "utf8",
            );

        verifyWebhookSignature(
          rawBody,
          req.header("x-billing-signature"),
          config.BILLING_WEBHOOK_SECRET,
        );

        let jsonBody: unknown;
        try {
          jsonBody = JSON.parse(rawBody.toString("utf8"));
        } catch {
          throw new BadRequestError(
            "Invalid JSON payload in billing webhook",
            "INVALID_JSON",
          );
        }

        const parsed = billingWebhookSchema.safeParse(jsonBody);
        if (!parsed.success) {
          throw new BadRequestError(
            "Invalid billing webhook payload",
            "VALIDATION_ERROR",
            parsed.error.issues.map((i) => ({
              path: i.path.join(".") || "(root)",
              message: i.message,
            })),
          );
        }

        const result = await processBillingWebhook(clients.admin, parsed.data);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

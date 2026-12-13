import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AppError,
  mapSupabaseError,
  NotFoundError,
  UnauthorizedError,
} from "../../lib/errors.js";
import type { PlanTier } from "../../types/domain.js";
import type { BillingWebhookPayload } from "./billing.schemas.js";

export function computeWebhookSignature(
  rawBody: Buffer | string,
  secret: string,
): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
): void {
  if (!secret) {
    throw new AppError(
      503,
      "WEBHOOK_NOT_CONFIGURED",
      "BILLING_WEBHOOK_SECRET is not configured on the server",
    );
  }

  if (!signatureHeader) {
    throw new UnauthorizedError("Missing x-billing-signature header");
  }

  const providedHex = signatureHeader.trim().replace(/^sha256=/i, "");
  const expectedHex = computeWebhookSignature(rawBody, secret);

  const providedBuf = Buffer.from(providedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new UnauthorizedError("Invalid webhook signature");
  }
}

function resolveTargetTier(payload: BillingWebhookPayload): PlanTier {
  if (payload.planTier) return payload.planTier;
  switch (payload.type) {
    case "checkout.completed":
    case "subscription.created":
    case "subscription.activated":
      return "pro";
    case "subscription.canceled":
    case "subscription.expired":
      return "free";
    case "subscription.updated":
      return "pro";
  }
}

export interface BillingWebhookResult {
  received: true;
  duplicate: boolean;
  eventId: string;
  userId?: string;
  plan_tier?: PlanTier;
}

export async function processBillingWebhook(
  adminClient: SupabaseClient,
  payload: BillingWebhookPayload,
): Promise<BillingWebhookResult> {
  // 1. Idempotency check
  const { data: existingEvent, error: lookupError } = await adminClient
    .from("billing_webhook_events")
    .select("provider_event_id")
    .eq("provider_event_id", payload.eventId)
    .maybeSingle<{ provider_event_id: string }>();

  if (lookupError) {
    throw mapSupabaseError(lookupError, "Failed to check webhook idempotency");
  }

  if (existingEvent) {
    return {
      received: true,
      duplicate: true,
      eventId: payload.eventId,
    };
  }

  // 2. Locate user profile by userId -> customerId -> email
  let profileQuery = adminClient
    .from("profiles")
    .select("id, plan_tier, billing_customer_id");

  if (payload.userId) {
    profileQuery = profileQuery.eq("id", payload.userId);
  } else if (payload.customerId) {
    profileQuery = profileQuery.eq("billing_customer_id", payload.customerId);
  } else if (payload.email) {
    profileQuery = profileQuery.ilike("email", payload.email);
  }

  const { data: profile, error: profileError } = await profileQuery.maybeSingle<{
    id: string;
    plan_tier: PlanTier;
    billing_customer_id: string | null;
  }>();

  if (profileError) {
    throw mapSupabaseError(profileError, "Failed to locate billing profile");
  }

  if (!profile) {
    throw new NotFoundError("No matching user profile found for billing event");
  }

  // 3. Apply plan tier update
  const nextTier = resolveTargetTier(payload);
  const updateFields: Record<string, unknown> = {
    plan_tier: nextTier,
  };

  if (payload.customerId !== undefined) {
    updateFields.billing_customer_id = payload.customerId;
  }
  if (payload.subscriptionId !== undefined) {
    updateFields.billing_subscription_id = payload.subscriptionId;
  }
  if (payload.expiresAt !== undefined) {
    updateFields.plan_expires_at = payload.expiresAt;
  } else if (nextTier === "free") {
    updateFields.plan_expires_at = null;
  }

  const { error: updateError } = await adminClient
    .from("profiles")
    .update(updateFields)
    .eq("id", profile.id);

  if (updateError) {
    throw mapSupabaseError(updateError, "Failed to update subscription tier");
  }

  // 4. Record webhook event for audit & idempotency
  const { error: insertError } = await adminClient
    .from("billing_webhook_events")
    .insert({
      provider_event_id: payload.eventId,
      event_type: payload.type,
      user_id: profile.id,
      payload,
    });

  if (insertError) {
    // Handle concurrent duplicate race cleanly
    if (insertError.code === "23505") {
      return {
        received: true,
        duplicate: true,
        eventId: payload.eventId,
      };
    }
    throw mapSupabaseError(insertError, "Failed to log billing webhook event");
  }

  return {
    received: true,
    duplicate: false,
    eventId: payload.eventId,
    userId: profile.id,
    plan_tier: nextTier,
  };
}

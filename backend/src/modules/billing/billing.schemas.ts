import { z } from "zod";

export const billingEventTypes = [
  "checkout.completed",
  "subscription.created",
  "subscription.activated",
  "subscription.updated",
  "subscription.canceled",
  "subscription.expired",
] as const;

export const billingWebhookSchema = z
  .object({
    eventId: z.string().trim().min(1, "eventId is required"),
    type: z.enum(billingEventTypes),
    userId: z.string().uuid().optional(),
    email: z.string().trim().email().optional(),
    customerId: z.string().trim().min(1).optional(),
    subscriptionId: z.string().trim().min(1).nullable().optional(),
    planTier: z.enum(["free", "pro"]).optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine(
    (data) => Boolean(data.userId || data.customerId || data.email),
    {
      message:
        "At least one account identifier (userId, customerId, or email) is required",
    },
  );

export type BillingWebhookPayload = z.infer<typeof billingWebhookSchema>;

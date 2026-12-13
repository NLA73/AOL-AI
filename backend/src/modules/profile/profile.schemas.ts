import { z } from "zod";

/**
 * Strict schema for PATCH /api/me matching SettingsData.user ({ name, initial }).
 * Strictly rejects unrecognized keys (such as plan_tier or billing fields)
 * to prevent client-side entitlement escalation.
 */
export const patchMeSchema = z
  .object({
    name: z.string().trim().min(1, "Name cannot be empty").max(80).optional(),
    initial: z
      .string()
      .trim()
      .max(2, "Initial must be at most 2 characters")
      .optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.initial !== undefined, {
    message: "At least one of 'name' or 'initial' must be provided",
  });

export type PatchMeInput = z.infer<typeof patchMeSchema>;

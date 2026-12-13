import { z } from "zod";

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0];
}

export function normalizeDomainList(sites: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of sites) {
    const domain = normalizeDomain(raw);
    if (!domain || !domain.includes(".")) continue;
    if (seen.has(domain)) continue;
    seen.add(domain);
    cleaned.push(domain);
  }
  return cleaned;
}

const focusLengthSchema = z.union([
  z.literal(15),
  z.literal(25),
  z.literal(35),
  z.literal(45),
]);

const breakLengthSchema = z.union([z.literal(5), z.literal(10), z.literal(15)]);

const sensitivitySchema = z.enum(["relaxed", "balanced", "sensitive"]);

const userProfileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  initial: z.string().trim().max(2),
});

export const putSettingsSchema = z.object({
  user: userProfileSchema,
  focusLength: focusLengthSchema,
  breakLength: breakLengthSchema,
  suggestRestAfterLongSessions: z.boolean(),
  restAfterMinutes: z.coerce.number().int().min(1).max(240),
  attentionCheck: z.object({
    useCamera: z.boolean(),
    sensitivity: sensitivitySchema,
  }),
  distractingSites: z.object({
    pauseBeforeOpening: z.boolean(),
    sites: z.array(z.string().max(255)).max(100).transform(normalizeDomainList),
  }),
  reminders: z.object({
    softChime: z.boolean(),
    shortTextMessage: z.boolean(),
    escalateIfDrifting: z.boolean(),
    remindAfterSec: z.coerce.number().int().min(10).max(600),
  }),
});

export const patchSettingsSchema = z
  .object({
    user: userProfileSchema.partial().optional(),
    focusLength: focusLengthSchema.optional(),
    breakLength: breakLengthSchema.optional(),
    suggestRestAfterLongSessions: z.boolean().optional(),
    restAfterMinutes: z.coerce.number().int().min(1).max(240).optional(),
    attentionCheck: z
      .object({
        useCamera: z.boolean().optional(),
        sensitivity: sensitivitySchema.optional(),
      })
      .optional(),
    distractingSites: z
      .object({
        pauseBeforeOpening: z.boolean().optional(),
        sites: z
          .array(z.string().max(255))
          .max(100)
          .transform(normalizeDomainList)
          .optional(),
      })
      .optional(),
    reminders: z
      .object({
        softChime: z.boolean().optional(),
        shortTextMessage: z.boolean().optional(),
        escalateIfDrifting: z.boolean().optional(),
        remindAfterSec: z.coerce.number().int().min(10).max(600).optional(),
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one settings field must be provided",
  });

export type PutSettingsInput = z.infer<typeof putSettingsSchema>;
export type PatchSettingsInput = z.infer<typeof patchSettingsSchema>;

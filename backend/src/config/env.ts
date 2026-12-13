import "dotenv/config";
import { z } from "zod";

const booleanString = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === "boolean") return val;
    return val.toLowerCase() === "true" || val === "1";
  });

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  SUPABASE_URL: z.string().url("SUPABASE_URL must be a valid URL"),
  SUPABASE_ANON_KEY: z.string().min(1, "SUPABASE_ANON_KEY is required"),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(1, "SUPABASE_SERVICE_ROLE_KEY is required"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  ALLOW_ALL_CHROME_EXTENSIONS: booleanString.default(true),
  CHROME_EXTENSION_IDS: z.string().default(""),
  BILLING_WEBHOOK_SECRET: z.string().default(""),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  TELEMETRY_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
});

export type AppEnv = z.infer<typeof envSchema> & {
  corsOriginsList: string[];
  chromeExtensionIdsList: string[];
};

function parseCommaList(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const isTest = source.NODE_ENV === "test";
  const merged: Record<string, string | undefined> = {
    ...source,
    ...(isTest
      ? {
          SUPABASE_URL:
            source.SUPABASE_URL || "https://test-project.supabase.co",
          SUPABASE_ANON_KEY: source.SUPABASE_ANON_KEY || "test-anon-key",
          SUPABASE_SERVICE_ROLE_KEY:
            source.SUPABASE_SERVICE_ROLE_KEY || "test-service-role-key",
          BILLING_WEBHOOK_SECRET:
            source.BILLING_WEBHOOK_SECRET || "test-webhook-secret",
        }
      : {}),
  };

  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const data = parsed.data;
  const corsOriginsList = Array.from(
    new Set([
      ...parseCommaList(data.CORS_ORIGINS),
      ...(data.NODE_ENV !== "production" ? ["http://localhost:5173"] : []),
    ]),
  );

  return {
    ...data,
    corsOriginsList,
    chromeExtensionIdsList: parseCommaList(data.CHROME_EXTENSION_IDS),
  };
}

export const env: AppEnv = loadEnv();

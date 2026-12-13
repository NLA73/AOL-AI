import { rateLimit } from "express-rate-limit";
import type { AppEnv } from "../config/env.js";

export function createApiRateLimiter(config: AppEnv) {
  return rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    limit: config.RATE_LIMIT_MAX,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.NODE_ENV === "test",
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests, please try again shortly.",
      },
    },
  });
}

export function createTelemetryRateLimiter(config: AppEnv) {
  return rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    limit: config.TELEMETRY_RATE_LIMIT_MAX,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.NODE_ENV === "test",
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Telemetry batch rate limit exceeded. Retry with backoff.",
      },
    },
  });
}

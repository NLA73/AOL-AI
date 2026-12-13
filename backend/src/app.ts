import cors, { type CorsOptions } from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env as defaultEnv, type AppEnv } from "./config/env.js";
import { ForbiddenError } from "./lib/errors.js";
import {
  createSupabaseClients,
  type SupabaseClients,
} from "./lib/supabase.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import {
  createErrorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";
import {
  createApiRateLimiter,
  createTelemetryRateLimiter,
} from "./middleware/rateLimit.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import {
  createBillingRouter,
  createBillingWebhookRouter,
} from "./modules/billing/billing.routes.js";
import { createProfileRouter } from "./modules/profile/profile.routes.js";
import { createSettingsRouter } from "./modules/settings/settings.routes.js";
import { createTasksRouter } from "./modules/tasks/tasks.routes.js";
import {
  createInsightsRouter,
  createTelemetryRouter,
} from "./modules/telemetry/telemetry.routes.js";

const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/([a-z]{32})$/;

export function isOriginAllowed(origin: string, config: AppEnv): boolean {
  if (config.corsOriginsList.includes(origin)) {
    return true;
  }

  const extMatch = CHROME_EXTENSION_ORIGIN_RE.exec(origin);
  if (extMatch) {
    if (config.ALLOW_ALL_CHROME_EXTENSIONS) {
      return true;
    }
    return config.chromeExtensionIdsList.includes(extMatch[1]);
  }

  // Also support non-standard extension IDs in dev if wildcard chrome-extension://* is enabled
  if (
    config.ALLOW_ALL_CHROME_EXTENSIONS &&
    origin.startsWith("chrome-extension://") &&
    origin.length > "chrome-extension://".length
  ) {
    return true;
  }

  return false;
}

export interface CreateAppOptions {
  config?: AppEnv;
  supabaseClients?: SupabaseClients;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const config = options.config ?? defaultEnv;
  const supabaseClients =
    options.supabaseClients ?? createSupabaseClients(config);

  const app = express();
  app.set("trust proxy", 1);

  // Security headers
  const helmetMiddleware = (
    typeof helmet === "function"
      ? helmet
      : (helmet as unknown as { default: unknown }).default
  ) as (options?: Record<string, unknown>) => express.RequestHandler;

  app.use(
    helmetMiddleware({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  // CORS for chrome-extension://* and http://localhost:5173 (+ configured CORS_ORIGINS)
  const corsOptions: CorsOptions = {
    origin(origin, callback) {
      // Allow server-to-server / curl / webhooks with no Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      if (isOriginAllowed(origin, config)) {
        callback(null, true);
        return;
      }
      callback(
        new ForbiddenError(
          `CORS origin not allowed: ${origin}`,
          "CORS_ORIGIN_NOT_ALLOWED",
        ),
      );
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
    maxAge: 86_400,
  };

  app.use(cors(corsOptions));

  // Mount billing webhook BEFORE express.json() so HMAC verification receives raw Buffer bytes
  app.use(
    "/api/webhooks/billing",
    createBillingWebhookRouter(supabaseClients, config),
  );

  // JSON body parser for all standard API routes (2mb allows cover image data URLs & 500-sample batches)
  app.use(express.json({ limit: "2mb" }));

  // Rate limiting
  const apiRateLimiter = createApiRateLimiter(config);
  const telemetryRateLimiter = createTelemetryRateLimiter(config);
  app.use("/api", apiRateLimiter);

  // Shared auth middleware
  const requireAuth = createAuthMiddleware(supabaseClients);

  // Health check
  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "anchorpoint-backend",
      timestamp: new Date().toISOString(),
    });
  });

  // Feature routes
  app.use("/api/auth", createAuthRouter(supabaseClients, requireAuth));
  app.use("/api/me", createProfileRouter(requireAuth));
  app.use("/api/billing", createBillingRouter(requireAuth));
  app.use("/api/tasks", createTasksRouter(requireAuth));
  app.use("/api/settings", createSettingsRouter(requireAuth));
  app.use(
    "/api/telemetry",
    createTelemetryRouter(requireAuth, telemetryRateLimiter),
  );
  app.use("/api/insights", createInsightsRouter(requireAuth));

  // 404 & centralized error handler
  app.use(notFoundHandler);
  app.use(createErrorHandler(config.NODE_ENV === "production"));

  return app;
}

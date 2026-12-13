import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp({ config: env });

const server = app.listen(env.PORT, () => {
  console.info(
    `[anchorpoint-backend] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`,
  );
});

function shutdown(signal: string) {
  console.info(`[anchorpoint-backend] received ${signal}, shutting down...`);
  server.close(() => {
    console.info("[anchorpoint-backend] HTTP server closed");
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

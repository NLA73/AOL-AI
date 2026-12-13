import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { createMockSupabase } from "./mockSupabase.js";

describe("App health, CORS, and 404 handling", () => {
  const config = loadEnv({
    NODE_ENV: "test",
    CORS_ORIGINS: "http://localhost:5173",
    ALLOW_ALL_CHROME_EXTENSIONS: "true",
  });

  const { clients } = createMockSupabase();
  const app = createApp({ config, supabaseClients: clients });

  it("GET /health returns 200 ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("anchorpoint-backend");
  });

  it("allows CORS for http://localhost:5173", async () => {
    const res = await request(app)
      .options("/api/me")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
  });

  it("allows CORS for chrome-extension://* origins", async () => {
    const extOrigin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
    const res = await request(app)
      .options("/api/tasks")
      .set("Origin", extOrigin)
      .set("Access-Control-Request-Method", "POST");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(extOrigin);
  });

  it("rejects untrusted origins with 403 CORS_ORIGIN_NOT_ALLOWED", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "https://evil.example.com");

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CORS_ORIGIN_NOT_ALLOWED");
  });

  it("returns 404 JSON error for unknown routes", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});

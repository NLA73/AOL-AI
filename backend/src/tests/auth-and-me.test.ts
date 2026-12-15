import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { createMockSupabase } from "./mockSupabase.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("Auth middleware & /api/me profile routes", () => {
  function setup() {
    const config = loadEnv({ NODE_ENV: "test" });
    const mock = createMockSupabase({
      tokens: {
        "valid-token": {
          id: USER_ID,
          email: "maya@example.com",
          user_metadata: { name: "Maya" },
        },
      },
      db: {
        profiles: [
          {
            id: USER_ID,
            email: "maya@example.com",
            name: "Maya",
            initial: "M",
            plan_tier: "free",
            billing_customer_id: null,
            plan_expires_at: null,
            created_at: "2026-12-12T00:00:00.000Z",
            updated_at: "2026-12-12T00:00:00.000Z",
          },
        ],
      },
    });
    return {
      app: createApp({ config, supabaseClients: mock.clients }),
      db: mock.db,
    };
  }

  it("rejects requests without Authorization header with 401", async () => {
    const { app } = setup();
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects invalid tokens with 401", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer bad-token");
    expect(res.status).toBe(401);
  });

  it("GET /api/me returns profile matching SettingsData.user + plan_tier", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer valid-token");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: USER_ID,
      email: "maya@example.com",
      name: "Maya",
      initial: "M",
      plan_tier: "free",
    });
  });

  it("PATCH /api/me updates name and derives initial", async () => {
    const { app } = setup();
    const res = await request(app)
      .patch("/api/me")
      .set("Authorization", "Bearer valid-token")
      .send({ name: "Jessica Ganda", initial: "jg" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Jessica Ganda");
    expect(res.body.initial).toBe("JG");
    expect(res.body.plan_tier).toBe("free");
  });

  it("PATCH /api/me rejects plan_tier self-escalation attempts", async () => {
    const { app, db } = setup();
    const res = await request(app)
      .patch("/api/me")
      .set("Authorization", "Bearer valid-token")
      .send({ name: "Hacker", plan_tier: "pro" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(db.profiles[0].plan_tier).toBe("free");
  });

  it("auto-provisions profile if missing on first authenticated call", async () => {
    const config = loadEnv({ NODE_ENV: "test" });
    const mock = createMockSupabase({
      tokens: {
        "new-user-token": {
          id: "22222222-2222-4222-8222-222222222222",
          email: "alex@example.com",
          user_metadata: { name: "Alex" },
        },
      },
    });
    const app = createApp({ config, supabaseClients: mock.clients });

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer new-user-token");

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Alex");
    expect(res.body.initial).toBe("A");
    expect(res.body.plan_tier).toBe("free");
  });

  it("POST /api/auth/logout revokes the user's access token server-side", async () => {
    const { app } = setup();

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", "Bearer valid-token");
    expect(logoutRes.status).toBe(204);

    // Token should now be revoked
    const afterLogout = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer valid-token");
    expect(afterLogout.status).toBe(401);
  });
});

import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { DEFAULT_SETTINGS_DATA } from "../types/domain.js";
import { createMockSupabase } from "./mockSupabase.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("Settings API (/api/settings) matching SettingsData", () => {
  function setup() {
    const config = loadEnv({ NODE_ENV: "test" });
    const mock = createMockSupabase({
      tokens: {
        "user-token": { id: USER_ID, email: "maya@example.com" },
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

  it("GET /api/settings auto-initializes defaults matching Settings.tsx", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/settings")
      .set("Authorization", "Bearer user-token");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(DEFAULT_SETTINGS_DATA);
  });

  it("PUT /api/settings normalizes domains and syncs user profile to /api/me", async () => {
    const { app } = setup();

    const putRes = await request(app)
      .put("/api/settings")
      .set("Authorization", "Bearer user-token")
      .send({
        user: { name: "Jessica", initial: "jg" },
        focusLength: 45,
        breakLength: 10,
        suggestRestAfterLongSessions: true,
        restAfterMinutes: 60,
        attentionCheck: {
          useCamera: true,
          sensitivity: "sensitive",
        },
        distractingSites: {
          pauseBeforeOpening: true,
          sites: [
            "https://www.YouTube.com/watch?v=123",
            "youtube.com",
            "reddit.com/r/all",
            "not-a-domain",
          ],
        },
        reminders: {
          softChime: false,
          shortTextMessage: true,
          escalateIfDrifting: true,
          remindAfterSec: 30,
        },
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.user).toEqual({ name: "Jessica", initial: "JG" });
    expect(putRes.body.distractingSites.sites).toEqual([
      "youtube.com",
      "reddit.com",
    ]);
    expect(putRes.body.focusLength).toBe(45);

    // Verify /api/me stays in sync
    const meRes = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer user-token");
    expect(meRes.status).toBe(200);
    expect(meRes.body.name).toBe("Jessica");
    expect(meRes.body.initial).toBe("JG");
  });

  it("PATCH /api/settings deep-merges nested sections without clobbering siblings", async () => {
    const { app } = setup();

    await request(app)
      .get("/api/settings")
      .set("Authorization", "Bearer user-token");

    const patchRes = await request(app)
      .patch("/api/settings")
      .set("Authorization", "Bearer user-token")
      .send({
        attentionCheck: { sensitivity: "relaxed" },
        reminders: { remindAfterSec: 60 },
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.attentionCheck).toEqual({
      useCamera: true,
      sensitivity: "relaxed",
    });
    expect(patchRes.body.reminders).toEqual({
      softChime: true,
      shortTextMessage: true,
      escalateIfDrifting: true,
      remindAfterSec: 60,
    });
  });
});

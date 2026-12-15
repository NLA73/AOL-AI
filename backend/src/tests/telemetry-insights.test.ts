import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { createMockSupabase } from "./mockSupabase.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const TASK_ID = "99999999-9999-4999-8999-999999999999";

describe("Telemetry Batch & Insights API (/api/telemetry/batch, /api/insights)", () => {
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

  it("returns valid empty-state InsightsData when no samples exist", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/insights?range=week")
      .set("Authorization", "Bearer user-token");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      range: "week",
      seriesByRange: { day: [], week: [], month: [] },
      totalDrifts: 0,
      driftWindowLabel: "0 drifts · 7d",
      distractions: [],
    });
    expect(Array.isArray(res.body.suggestions)).toBe(true);
    expect(res.body.suggestions.length).toBeGreaterThan(0);
  });

  it("accepts AiAnalysisSample[] directly + optional fields + future AI fields in metadata JSONB, deduplicates retries, and computes InsightsData", async () => {
    const { app, db } = setup();

    const now = Date.now();
    // Place samples at a recent UTC hour within the last 24h
    const todayDate = new Date(now).toISOString().slice(0, 10);

    const batch = [
      // Plain AiAnalysisSample (exact frontend default shape)
      {
        id: "sample-1",
        timestamp: now - 30_000,
        dateIso: todayDate,
        dayLabel: "Sat",
        cameraGazeScore: 92,
        screenRelevance: 95,
        focusScore: 93,
        state: "focused",
        durationSec: 600,
      },
      // Enriched sample with optional fields + unknown future AI fields -> stored in metadata JSONB
      {
        id: "sample-2",
        timestamp: now - 25_000,
        dateIso: todayDate,
        dayLabel: "Sat",
        cameraGazeScore: 40,
        screenRelevance: 15,
        focusScore: 30,
        state: "distracted",
        durationSec: 5,
        session_id: "sess-abc",
        task_id: TASK_ID,
        event_type: "site_drift",
        domain: "https://www.youtube.com/watch?v=abc",
        metadata: { modelVersion: "face-v2" },
        earBlinkRate: 0.31,
      },
      // False-alarm sample marked "studying" -> should be excluded from drift counts
      {
        id: "sample-3",
        timestamp: now - 20_000,
        dateIso: todayDate,
        dayLabel: "Sat",
        cameraGazeScore: 35,
        screenRelevance: 95,
        focusScore: 55,
        state: "zoning_out",
        durationSec: 5,
        user_feedback: "studying",
      },
      // Genuine gaze drift sample
      {
        id: "sample-4",
        timestamp: now - 15_000,
        dateIso: todayDate,
        dayLabel: "Sat",
        cameraGazeScore: 25,
        screenRelevance: 95,
        focusScore: 53,
        state: "zoning_out",
        durationSec: 5,
      },
    ];

    const ingest1 = await request(app)
      .post("/api/telemetry/batch")
      .set("Authorization", "Bearer user-token")
      .send(batch);

    expect(ingest1.status).toBe(201);
    expect(ingest1.body).toEqual({ inserted: 4, skipped: 0, total: 4 });

    // Verify optional fields and extra future AI keys landed in metadata JSONB
    const enrichedRow = db.telemetry_samples.find(
      (r) => r.client_sample_id === "sample-2",
    );
    expect(enrichedRow).toMatchObject({
      session_id: "sess-abc",
      task_id: TASK_ID,
      event_type: "site_drift",
      domain: "youtube.com",
      metadata: {
        modelVersion: "face-v2",
        earBlinkRate: 0.31,
      },
    });

    // Retry same batch -> idempotent (0 inserted, 4 skipped)
    const ingestRetry = await request(app)
      .post("/api/telemetry/batch")
      .set("Authorization", "Bearer user-token")
      .send({ samples: batch });

    expect(ingestRetry.status).toBe(201);
    expect(ingestRetry.body).toEqual({ inserted: 0, skipped: 4, total: 4 });

    // Query GET /api/insights?range=day
    const insightsRes = await request(app)
      .get("/api/insights?range=day")
      .set("Authorization", "Bearer user-token");

    expect(insightsRes.status).toBe(200);
    expect(insightsRes.body.range).toBe("day");
    expect(insightsRes.body.seriesByRange.day.length).toBeGreaterThan(0);
    expect(insightsRes.body.seriesByRange.week.length).toBeGreaterThan(0);
    expect(insightsRes.body.seriesByRange.month.length).toBeGreaterThan(0);
    // 2 drifts total (sample-2 youtube.com + sample-4 zoning_out); sample-3 excluded due to user_feedback="studying"
    expect(insightsRes.body.totalDrifts).toBe(2);
    expect(insightsRes.body.driftWindowLabel).toBe("2 drifts · 24h");
    expect(insightsRes.body.distractions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "youtube.com",
          count: 1,
          category: "site",
        }),
        expect.objectContaining({
          label: "Zoning out / gaze drift",
          count: 1,
          category: "gaze",
        }),
      ]),
    );
    expect(insightsRes.body.peakBadgeText).toContain("10m peak");
    expect(insightsRes.body.suggestions).toHaveLength(3);
  });

  it("paginates beyond 1000 telemetry samples when computing insights", async () => {
    const { app, db } = setup();
    const now = Date.now();
    const todayDate = new Date(now).toISOString().slice(0, 10);

    // Seed 1,250 samples directly in DB (> PostgREST 1,000-row single-page limit)
    for (let i = 0; i < 1250; i++) {
      db.telemetry_samples.push({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        user_id: USER_ID,
        client_sample_id: `paged-${i}`,
        sample_timestamp: now - (1250 - i) * 5_000,
        date_iso: todayDate,
        day_label: "Sat",
        camera_gaze_score: 90,
        screen_relevance: 95,
        focus_score: 92,
        state: "focused",
        duration_sec: 5,
        session_id: "sess-page",
        task_id: null,
        event_type: "sample",
        domain: null,
        user_feedback: null,
        metadata: {},
      });
    }

    const res = await request(app)
      .get("/api/insights?range=day")
      .set("Authorization", "Bearer user-token");

    expect(res.status).toBe(200);
    expect(res.body.badgeText).toBe("1250 samples");
    expect(res.body.computeFooterText).toContain("1250");
  });
});

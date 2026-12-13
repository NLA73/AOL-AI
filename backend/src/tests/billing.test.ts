import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { computeWebhookSignature } from "../modules/billing/billing.service.js";
import { createMockSupabase } from "./mockSupabase.js";

const FREE_USER_ID = "11111111-1111-4111-8111-111111111111";
const PRO_USER_ID = "22222222-2222-4222-8222-222222222222";
const EXPIRED_PRO_ID = "33333333-3333-4333-8333-333333333333";
const WEBHOOK_SECRET = "whsec_unit_test_secret";

describe("Billing entitlements, requirePro middleware, and webhook stub", () => {
  function setup() {
    const config = loadEnv({
      NODE_ENV: "test",
      BILLING_WEBHOOK_SECRET: WEBHOOK_SECRET,
    });
    const mock = createMockSupabase({
      tokens: {
        "free-token": { id: FREE_USER_ID, email: "free@example.com" },
        "pro-token": { id: PRO_USER_ID, email: "pro@example.com" },
        "expired-token": { id: EXPIRED_PRO_ID, email: "expired@example.com" },
      },
      db: {
        profiles: [
          {
            id: FREE_USER_ID,
            email: "free@example.com",
            name: "Free User",
            initial: "F",
            plan_tier: "free",
            billing_customer_id: null,
            plan_expires_at: null,
            created_at: "2026-12-12T00:00:00.000Z",
            updated_at: "2026-12-12T00:00:00.000Z",
          },
          {
            id: PRO_USER_ID,
            email: "pro@example.com",
            name: "Pro User",
            initial: "P",
            plan_tier: "pro",
            billing_customer_id: "cus_pro_123",
            plan_expires_at: "2099-01-01T00:00:00.000Z",
            created_at: "2026-12-12T00:00:00.000Z",
            updated_at: "2026-12-12T00:00:00.000Z",
          },
          {
            id: EXPIRED_PRO_ID,
            email: "expired@example.com",
            name: "Expired Pro",
            initial: "E",
            plan_tier: "pro",
            billing_customer_id: "cus_exp_456",
            plan_expires_at: "2020-01-01T00:00:00.000Z",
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

  it("requirePro blocks free users with 403 PRO_REQUIRED", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/insights/export?range=week")
      .set("Authorization", "Bearer free-token");

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("PRO_REQUIRED");
    expect(res.body.error.details).toMatchObject({
      requiredTier: "pro",
      currentTier: "free",
      expired: false,
    });
  });

  it("requirePro blocks expired pro users with 403 PRO_REQUIRED", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/insights/export?range=week")
      .set("Authorization", "Bearer expired-token");

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("PRO_REQUIRED");
    expect(res.body.error.details.expired).toBe(true);
  });

  it("requirePro allows active pro users", async () => {
    const { app } = setup();
    const res = await request(app)
      .get("/api/insights/export?range=week")
      .set("Authorization", "Bearer pro-token");

    expect(res.status).toBe(200);
    expect(res.body.range).toBe("week");
    expect(res.body.insights).toBeDefined();
  });

  it("POST /api/webhooks/billing rejects invalid signature", async () => {
    const { app } = setup();
    const body = JSON.stringify({
      eventId: "evt_bad_sig",
      type: "checkout.completed",
      userId: FREE_USER_ID,
    });

    const res = await request(app)
      .post("/api/webhooks/billing")
      .set("Content-Type", "application/json")
      .set("x-billing-signature", "sha256=deadbeef")
      .send(body);

    expect(res.status).toBe(401);
  });

  it("POST /api/webhooks/billing upgrades user to pro, handles idempotent replay, and downgrades on cancel", async () => {
    const { app, db } = setup();

    // 1. Upgrade to Pro
    const upgradeBody = JSON.stringify({
      eventId: "evt_upgrade_1",
      type: "subscription.activated",
      userId: FREE_USER_ID,
      customerId: "cus_new_999",
      subscriptionId: "sub_999",
      expiresAt: "2099-12-31T23:59:59.000Z",
    });
    const upgradeSig = `sha256=${computeWebhookSignature(upgradeBody, WEBHOOK_SECRET)}`;

    const res1 = await request(app)
      .post("/api/webhooks/billing")
      .set("Content-Type", "application/json")
      .set("x-billing-signature", upgradeSig)
      .send(upgradeBody);

    expect(res1.status).toBe(200);
    expect(res1.body).toMatchObject({
      received: true,
      duplicate: false,
      userId: FREE_USER_ID,
      plan_tier: "pro",
    });
    expect(db.profiles[0].plan_tier).toBe("pro");

    // Now the formerly free user passes requirePro
    const exportRes = await request(app)
      .get("/api/insights/export?range=day")
      .set("Authorization", "Bearer free-token");
    expect(exportRes.status).toBe(200);

    // 2. Idempotent replay of the exact same eventId
    const resReplay = await request(app)
      .post("/api/webhooks/billing")
      .set("Content-Type", "application/json")
      .set("x-billing-signature", upgradeSig)
      .send(upgradeBody);

    expect(resReplay.status).toBe(200);
    expect(resReplay.body.duplicate).toBe(true);

    // 3. Downgrade via customerId on cancellation
    const cancelBody = JSON.stringify({
      eventId: "evt_cancel_1",
      type: "subscription.canceled",
      customerId: "cus_new_999",
    });
    const cancelSig = computeWebhookSignature(cancelBody, WEBHOOK_SECRET);

    const resCancel = await request(app)
      .post("/api/webhooks/billing")
      .set("Content-Type", "application/json")
      .set("x-billing-signature", cancelSig)
      .send(cancelBody);

    expect(resCancel.status).toBe(200);
    expect(resCancel.body.plan_tier).toBe("free");
    expect(db.profiles[0].plan_tier).toBe("free");
  });
});

import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { createMockSupabase } from "./mockSupabase.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("Tasks CRUD API (/api/tasks) matching TodoTaskItem", () => {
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
    return { app: createApp({ config, supabaseClients: mock.clients }) };
  }

  it("supports full create, list, get, put, patch, delete lifecycle", async () => {
    const { app } = setup();

    // POST /api/tasks (endTime auto-derived from startTime + focusMinutes)
    const createRes = await request(app)
      .post("/api/tasks")
      .set("Authorization", "Bearer user-token")
      .send({
        title: "Annotate Cognitive Load Paper",
        date: "2026-12-12",
        startTime: "10:00",
        focusMinutes: 30,
        breakMinutes: 5,
        notifyWhenDistracted: true,
        description: "Focus on sections 2 and 3",
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body).toMatchObject({
      title: "Annotate Cognitive Load Paper",
      date: "2026-12-12",
      startTime: "10:00",
      endTime: "10:30",
      focusMinutes: 30,
      breakMinutes: 5,
      notifyWhenDistracted: true,
      description: "Focus on sections 2 and 3",
      done: false,
    });
    const taskId = createRes.body.id as string;
    expect(taskId).toMatch(/^[0-9a-f-]{36}$/i);

    // GET /api/tasks with filter=today
    const listRes = await request(app)
      .get("/api/tasks?filter=today&todayIso=2026-12-12")
      .set("Authorization", "Bearer user-token");
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(taskId);

    // GET /api/tasks/:id
    const getRes = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", "Bearer user-token");
    expect(getRes.status).toBe(200);
    expect(getRes.body.title).toBe("Annotate Cognitive Load Paper");

    // PATCH /api/tasks/:id (recomputes endTime when focusMinutes changes + marks done)
    const patchRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", "Bearer user-token")
      .send({ focusMinutes: 45, done: true });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.endTime).toBe("10:45");
    expect(patchRes.body.done).toBe(true);

    // PUT /api/tasks/:id
    const putRes = await request(app)
      .put(`/api/tasks/${taskId}`)
      .set("Authorization", "Bearer user-token")
      .send({
        title: "Revised Paper Notes",
        date: "2026-12-13",
        startTime: "09:00",
        endTime: "09:25",
        focusMinutes: 25,
        breakMinutes: 5,
        notifyWhenDistracted: false,
        done: false,
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body).toMatchObject({
      id: taskId,
      title: "Revised Paper Notes",
      date: "2026-12-13",
      startTime: "09:00",
      endTime: "09:25",
      notifyWhenDistracted: false,
      done: false,
    });

    // DELETE /api/tasks/:id
    const delRes = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Authorization", "Bearer user-token");
    expect(delRes.status).toBe(204);

    // Subsequent GET returns 404
    const afterDel = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", "Bearer user-token");
    expect(afterDel.status).toBe(404);
  });

  it("rejects invalid time ranges where endTime <= startTime", async () => {
    const { app } = setup();
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", "Bearer user-token")
      .send({
        title: "Invalid Task",
        date: "2026-12-12",
        startTime: "14:00",
        endTime: "13:30",
        focusMinutes: 30,
        breakMinutes: 5,
        notifyWhenDistracted: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

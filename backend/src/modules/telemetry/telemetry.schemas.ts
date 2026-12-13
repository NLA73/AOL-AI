import { z } from "zod";
import { normalizeDomain } from "../settings/settings.schemas.js";
import type { TelemetrySampleInput } from "../../types/domain.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const KNOWN_SAMPLE_KEYS = new Set([
  "id",
  "timestamp",
  "dateIso",
  "dayLabel",
  "cameraGazeScore",
  "screenRelevance",
  "focusScore",
  "state",
  "durationSec",
  "session_id",
  "sessionId",
  "task_id",
  "taskId",
  "event_type",
  "eventType",
  "domain",
  "user_feedback",
  "userFeedback",
  "metadata",
]);

const rawSampleSchema = z
  .object({
    id: z.string().trim().min(1, "Sample id is required").max(128),
    timestamp: z.coerce.number().int().positive("timestamp must be epoch ms"),
    dateIso: z
      .string()
      .regex(ISO_DATE_RE, "dateIso must be YYYY-MM-DD"),
    dayLabel: z.string().trim().min(1).max(16),
    cameraGazeScore: z.coerce.number().min(0).max(100),
    screenRelevance: z.coerce.number().min(0).max(100),
    focusScore: z.coerce.number().min(0).max(100),
    state: z.enum(["focused", "zoning_out", "distracted", "away"]),
    durationSec: z.coerce.number().min(0).max(86_400),
    // Optional extensible fields (canonical snake_case + camelCase aliases)
    session_id: z.string().trim().max(128).nullable().optional(),
    sessionId: z.string().trim().max(128).nullable().optional(),
    task_id: z.string().uuid().nullable().optional(),
    taskId: z.string().uuid().nullable().optional(),
    event_type: z.string().trim().min(1).max(64).nullable().optional(),
    eventType: z.string().trim().min(1).max(64).nullable().optional(),
    domain: z.string().trim().max(255).nullable().optional(),
    user_feedback: z.string().trim().max(64).nullable().optional(),
    userFeedback: z.string().trim().max(64).nullable().optional(),
    metadata: z.record(z.unknown()).optional(),
  })
  .passthrough()
  .transform((raw): TelemetrySampleInput => {
    const extraFields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (!KNOWN_SAMPLE_KEYS.has(key) && value !== undefined) {
        extraFields[key] = value;
      }
    }

    const mergedMetadata: Record<string, unknown> = {
      ...extraFields,
      ...(raw.metadata ?? {}),
    };

    const rawDomain = raw.domain ?? null;
    const normalizedDomain = rawDomain ? normalizeDomain(rawDomain) || null : null;

    return {
      id: raw.id,
      timestamp: raw.timestamp,
      dateIso: raw.dateIso,
      dayLabel: raw.dayLabel,
      cameraGazeScore: Math.round(raw.cameraGazeScore),
      screenRelevance: Math.round(raw.screenRelevance),
      focusScore: Math.round(raw.focusScore),
      state: raw.state,
      durationSec: raw.durationSec,
      session_id: raw.session_id ?? raw.sessionId ?? null,
      task_id: raw.task_id ?? raw.taskId ?? null,
      event_type: raw.event_type ?? raw.eventType ?? "sample",
      domain: normalizedDomain,
      user_feedback: raw.user_feedback ?? raw.userFeedback ?? null,
      metadata: mergedMetadata,
    };
  });

const batchArraySchema = z
  .array(rawSampleSchema)
  .min(1, "Telemetry batch must contain at least 1 sample")
  .max(500, "Telemetry batch cannot exceed 500 samples");

/**
 * Accepts AiAnalysisSample[] directly (default shape) OR { samples: AiAnalysisSample[] }.
 */
export const telemetryBatchSchema = z
  .union([
    batchArraySchema,
    z.object({
      samples: batchArraySchema,
    }),
  ])
  .transform((payload) =>
    Array.isArray(payload) ? payload : payload.samples,
  );

export const insightsQuerySchema = z.object({
  range: z.enum(["day", "week", "month"]).default("week"),
  tzOffsetMinutes: z.coerce.number().int().min(-840).max(840).optional(),
});

export type InsightsQuery = z.infer<typeof insightsQuerySchema>;

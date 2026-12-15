import type { SupabaseClient } from "@supabase/supabase-js";
import { mapSupabaseError } from "../../lib/errors.js";
import type {
  AttentionState,
  InsightsData,
  StoredTelemetrySample,
  TelemetrySampleInput,
} from "../../types/domain.js";
import { buildInsightsData } from "./insights.engine.js";
import type { InsightsQuery } from "./telemetry.schemas.js";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const TELEMETRY_PAGE_SIZE = 1000;
const TELEMETRY_MAX_ROWS = 50_000;

export interface TelemetrySampleRow {
  id: string;
  user_id: string;
  client_sample_id: string;
  sample_timestamp: number;
  date_iso: string;
  day_label: string;
  camera_gaze_score: number;
  screen_relevance: number;
  focus_score: number;
  state: AttentionState;
  duration_sec: number;
  session_id: string | null;
  task_id: string | null;
  event_type: string | null;
  domain: string | null;
  user_feedback: string | null;
  metadata: Record<string, unknown> | null;
}

const TELEMETRY_SELECT_COLUMNS =
  "id, user_id, client_sample_id, sample_timestamp, date_iso, day_label, camera_gaze_score, screen_relevance, focus_score, state, duration_sec, session_id, task_id, event_type, domain, user_feedback, metadata";

function rowToStoredSample(row: TelemetrySampleRow): StoredTelemetrySample {
  return {
    dbId: row.id,
    id: row.client_sample_id,
    timestamp: Number(row.sample_timestamp),
    dateIso: row.date_iso,
    dayLabel: row.day_label,
    cameraGazeScore: row.camera_gaze_score,
    screenRelevance: row.screen_relevance,
    focusScore: row.focus_score,
    state: row.state,
    durationSec: Number(row.duration_sec),
    session_id: row.session_id,
    task_id: row.task_id,
    event_type: row.event_type,
    domain: row.domain,
    user_feedback: row.user_feedback,
    metadata: row.metadata ?? {},
  };
}

export interface BatchIngestResult {
  inserted: number;
  skipped: number;
  total: number;
}

export async function ingestTelemetryBatch(
  userClient: SupabaseClient,
  userId: string,
  samples: TelemetrySampleInput[],
): Promise<BatchIngestResult> {
  // Deduplicate within the incoming batch by client sample id
  const uniqueById = new Map<string, TelemetrySampleInput>();
  for (const sample of samples) {
    uniqueById.set(sample.id, sample);
  }
  const deduped = [...uniqueById.values()];

  const rows = deduped.map((s) => ({
    user_id: userId,
    client_sample_id: s.id,
    sample_timestamp: s.timestamp,
    date_iso: s.dateIso,
    day_label: s.dayLabel,
    camera_gaze_score: s.cameraGazeScore,
    screen_relevance: s.screenRelevance,
    focus_score: s.focusScore,
    state: s.state,
    duration_sec: s.durationSec,
    session_id: s.session_id ?? null,
    task_id: s.task_id ?? null,
    event_type: s.event_type ?? "sample",
    domain: s.domain ?? null,
    user_feedback: s.user_feedback ?? null,
    metadata: s.metadata ?? {},
  }));

  const { data, error } = await userClient
    .from("telemetry_samples")
    .upsert(rows, {
      onConflict: "user_id,client_sample_id",
      ignoreDuplicates: true,
    })
    .select("client_sample_id")
    .returns<{ client_sample_id: string }[]>();

  if (error) {
    throw mapSupabaseError(error, "Failed to ingest telemetry batch");
  }

  const inserted = data?.length ?? 0;
  return {
    inserted,
    skipped: Math.max(0, samples.length - inserted),
    total: samples.length,
  };
}

async function fetchRecentSamples(
  userClient: SupabaseClient,
  userId: string,
  nowMs: number,
): Promise<StoredTelemetrySample[]> {
  const cutoffMs = nowMs - THIRTY_DAYS_MS;
  const rows: TelemetrySampleRow[] = [];

  for (let from = 0; from < TELEMETRY_MAX_ROWS; from += TELEMETRY_PAGE_SIZE) {
    const to = from + TELEMETRY_PAGE_SIZE - 1;
    const { data, error } = await userClient
      .from("telemetry_samples")
      .select(TELEMETRY_SELECT_COLUMNS)
      .eq("user_id", userId)
      .gte("sample_timestamp", cutoffMs)
      .order("sample_timestamp", { ascending: true })
      .range(from, to)
      .returns<TelemetrySampleRow[]>();

    if (error) {
      throw mapSupabaseError(error, "Failed to query telemetry samples");
    }

    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < TELEMETRY_PAGE_SIZE) {
      break;
    }
  }

  return rows.map(rowToStoredSample);
}

export async function getInsightsForUser(
  userClient: SupabaseClient,
  userId: string,
  query: InsightsQuery,
  nowMs: number = Date.now(),
): Promise<InsightsData> {
  const samples = await fetchRecentSamples(userClient, userId, nowMs);
  return buildInsightsData(samples, query.range, {
    nowMs,
    tzOffsetMinutes: query.tzOffsetMinutes,
  });
}

export async function exportInsightsForUser(
  userClient: SupabaseClient,
  userId: string,
  query: InsightsQuery,
  nowMs: number = Date.now(),
) {
  const samples = await fetchRecentSamples(userClient, userId, nowMs);
  const insights = buildInsightsData(samples, query.range, {
    nowMs,
    tzOffsetMinutes: query.tzOffsetMinutes,
  });

  return {
    exportedAt: new Date(nowMs).toISOString(),
    range: query.range,
    sampleCount: samples.length,
    insights,
    samples,
  };
}

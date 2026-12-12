import type { AiAnalysisSample } from "../ai/focusTelemetry";
import type { NudgeLevel, NudgePayload } from "./types";

export const NUDGE_CONFIG = {
  /** Consecutive non-focused samples that count as ONE drift (4 x 5s = 20s). */
  driftStreakSamples: 4,
  /** Drifts are counted inside this rolling window. */
  windowMs: 5 * 60 * 1000,
  /** Drift number that triggers the firm warning + auto-pause. */
  maxDrifts: 3,
} as const;

export const DEFAULT_DRIFT_AFTER_SEC = 20;
export const DRIFT_AFTER_OPTIONS_SEC = [10, 20, 30, 60, 120, 300] as const;

export const clampDriftAfterSec = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n)
    ? Math.min(600, Math.max(10, Math.round(n)))
    : DEFAULT_DRIFT_AFTER_SEC;
};

/** Drift window grows with the threshold so 3 drifts always fit inside it. */
const windowFor = (driftAfterSec?: number) =>
  Math.max(
    NUDGE_CONFIG.windowMs,
    (clampDriftAfterSec(driftAfterSec ?? DEFAULT_DRIFT_AFTER_SEC) * 4 + 60) *
      1000,
  );

export interface NudgeEngineState {
  streak: number;
  driftTimes: number[];
  snoozeUntil: number;
}

export const createNudgeEngineState = (): NudgeEngineState => ({
  streak: 0,
  driftTimes: [],
  snoozeUntil: 0,
});

export const snoozeEngine = (
  s: NudgeEngineState,
  ms: number,
  now: number,
): NudgeEngineState => ({ ...s, snoozeUntil: now + ms });

/** "I was studying" → that drift was a false alarm. */
export const forgiveLastDrift = (s: NudgeEngineState): NudgeEngineState => ({
  ...s,
  driftTimes: s.driftTimes.slice(0, -1),
});

const pad2 = (n: number) => String(n).padStart(2, "0");
export const formatMmSs = (totalSeconds: number) =>
  `${pad2(Math.floor(totalSeconds / 60))}:${pad2(totalSeconds % 60)}`;

type DriftReason =
  | { kind: "state"; state: AiAnalysisSample["state"]; secsOff: number }
  | { kind: "site"; host: string };

function buildPayload(
  level: NudgeLevel,
  reason: DriftReason,
  now: number,
  remainingSeconds: number,
  driftCount: number,
  windowMs: number,
  taskTitle?: string,
): NudgePayload {
  const remainingLabel = formatMmSs(Math.max(0, remainingSeconds));
  const base = {
    id: `nudge-${now}-${level}`,
    level,
    remainingLabel,
    driftCount,
    maxDrifts: NUDGE_CONFIG.maxDrifts,
    createdAt: Date.now(),
  };

  if (level === 1) {
    return {
      ...base,
      title: "Drifting a little?",
      body:
        reason.kind === "site"
          ? `${reason.host} can wait — still on ${taskTitle ?? "your task"}?`
          : taskTitle
            ? `No rush — still on ${taskTitle}?`
            : "No rush — ready to jump back in?",
    };
  }

  if (level === 2) {
    const text =
      reason.kind === "site"
        ? `You opened ${reason.host} during your focus session.`
        : reason.state === "away"
          ? `You stepped away for about ${reason.secsOff} seconds.`
          : reason.state === "distracted"
            ? `You've been on a distracting tab for about ${reason.secsOff} seconds.`
            : `You looked away for about ${reason.secsOff} seconds.`;
    return { ...base, title: "Still with me?", body: text };
  }

  return {
    ...base,
    title: "Focus paused — time to reset",
    body: `You've drifted ${driftCount} times in the last ${Math.round(windowMs / 60000)} minutes. Your session at ${remainingLabel} is paused to protect your streak.`,
  };
}

/** Registers one drift (from any source) and builds the matching nudge. */
function registerDrift(
  state: NudgeEngineState,
  now: number,
  reason: DriftReason,
  ctx: { taskTitle?: string; remainingSeconds: number; driftAfterSec?: number },
): { state: NudgeEngineState; nudge: NudgePayload | null } {
  const { maxDrifts } = NUDGE_CONFIG;
  const windowMs = windowFor(ctx.driftAfterSec);

  if (now < state.snoozeUntil) {
    return { state: { ...state, streak: 0 }, nudge: null };
  }

  const driftTimes = [
    ...state.driftTimes.filter((t) => now - t <= windowMs),
    now,
  ];
  const driftCount = Math.min(maxDrifts, driftTimes.length);
  const level = driftCount as NudgeLevel;

  return {
    state: {
      ...state,
      // restart the streak so CONTINUED distraction counts as the next drift
      streak: 0,
      // after the firm warning the counter starts fresh
      driftTimes: level === 3 ? [] : driftTimes,
    },
    nudge: buildPayload(
      level,
      reason,
      now,
      ctx.remainingSeconds,
      driftCount,
      windowMs,
      ctx.taskTitle,
    ),
  };
}

/**
 * Feed one telemetry sample. Every `driftStreakSamples` consecutive
 * non-focused samples = one drift, even if the user never refocuses:
 * ~20s → soft, ~40s → gentle, ~60s → firm warning (timer paused).
 */
export function evaluateNudge(
  state: NudgeEngineState,
  sample: AiAnalysisSample,
  ctx: { taskTitle?: string; remainingSeconds: number; driftAfterSec?: number },
): { state: NudgeEngineState; nudge: NudgePayload | null } {
  const now = sample.timestamp;
  const sampleSec = sample.durationSec || 5;
  const needed = Math.max(
    1,
    Math.round(
      clampDriftAfterSec(ctx.driftAfterSec ?? DEFAULT_DRIFT_AFTER_SEC) /
        sampleSec,
    ),
  );

  if (sample.state === "focused") {
    return {
      state: {
        ...state,
        streak: 0,
        driftTimes: state.driftTimes.filter(
          (t) => now - t <= windowFor(ctx.driftAfterSec),
        ),
      },
      nudge: null,
    };
  }

  const streak = state.streak + 1;
  if (streak < needed) {
    return { state: { ...state, streak }, nudge: null };
  }

  const secsOff = Math.round(streak * sampleSec);
  return registerDrift(
    state,
    now,
    { kind: "state", state: sample.state, secsOff },
    ctx,
  );
}

/** User opened / continued to a distracting site → counts as a drift. */
export function evaluateSiteDrift(
  state: NudgeEngineState,
  host: string,
  ctx: { taskTitle?: string; remainingSeconds: number; driftAfterSec?: number },
  now: number = Date.now(),
) {
  return registerDrift(state, now, { kind: "site", host }, ctx);
}

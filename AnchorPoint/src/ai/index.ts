// AI Attention Monitoring System
// Ekspor semua komponen dan utilitas untuk digunakan di aplikasi AnchorPoint

export {
  useAttentionMonitor,
  DEFAULT_ATTENTION_CONFIG,
  DISTRACTION_REASON_LABELS,
} from "./useAttentionMonitor";

export {
  classifyTabActivity,
  queryActiveTabContext,
  DEFAULT_PRODUCTIVE_DOMAINS,
  DEFAULT_SOCIAL_DISTRACTING_DOMAINS,
  type TabClassification,
  type TabClassificationResult,
} from "./tabClassifier";

export { useFocusTimerAI, FocusTimerWithAI } from "./FocusTimerIntegrationExample";
export {
  FocusTimerWithAIIntegration,
  useFocusTimerAIWrapper,
} from "./FocusTimerAIIntegration";

export type {
  AttentionState,
  CameraStatus,
  DistractionReason,
  DistractionRecord,
  AttentionEvent,
  AttentionConfig,
  StartMonitoringOptions,
  LiveAttentionMetrics,
  SessionSummary,
  NotificationParams,
  AttentionMonitorAPI,
} from "./attentionTypes";

export { StudyTimer } from "./StudyTimer";
export { AttentionNotification, showNotification } from "./AttentionNotification";
export { AIAttentionDemoApp } from "./DemoApp";

export {
  createNudgeEngineState,
  evaluateNudge,
  evaluateSiteDrift,
  formatMmSs,
  clampDriftAfterSec,
  DRIFT_AFTER_OPTIONS_SEC,
} from "../nudge/nudgeEngine";

export type {
  AttentionState as AiAttentionState,
  AiAnalysisSample,
} from "./focusTelemetry";

import { createNudgeEngineState, evaluateNudge } from "../nudge/nudgeEngine";
import type { AiAnalysisSample } from "./focusTelemetry";

export function createAIBasedNudgeEvaluator() {
  let state = createNudgeEngineState();
  return {
    evaluateFromAI: (
      aiSample: AiAnalysisSample,
      ctx: { taskTitle?: string; remainingSeconds: number; driftAfterSec?: number },
    ) => {
      const result = evaluateNudge(state, aiSample, ctx);
      state = result.state;
      return result;
    },
    reset: () => {
      state = createNudgeEngineState();
    },
  };
}

export const CONFIG_PRESETS = {
  STRICT: {
    detectionFps: 10,
    distractionBufferMs: 3000,
    headPoseThreshold: 20,
    notificationCooldownMs: 8000,
  },
  LENIENT: {
    detectionFps: 6,
    distractionBufferMs: 6000,
    headPoseThreshold: 30,
    notificationCooldownMs: 15000,
  },
  PERFORMANCE: {
    detectionFps: 5,
    distractionBufferMs: 8000,
    headPoseThreshold: 35,
    notificationCooldownMs: 20000,
  },
} as const;

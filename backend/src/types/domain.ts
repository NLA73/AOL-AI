/**
 * Canonical TypeScript domain types matching frontend/AnchorPoint contracts
 * (TodoList.tsx, Settings.tsx, ai/focusTelemetry.ts, Insights.tsx)
 * plus backend profile, billing, and extensible telemetry types.
 */

export type PlanTier = "free" | "pro";

// --- Profile & Settings (Settings.tsx) ---

export type FocusLength = 15 | 25 | 35 | 45;
export type BreakLength = 5 | 10 | 15;
export type AttentionSensitivity = "relaxed" | "balanced" | "sensitive";

export interface UserProfile {
  name: string;
  initial: string;
}

export interface ProfileResponse extends UserProfile {
  id: string;
  email: string | null;
  plan_tier: PlanTier;
  billing_customer_id: string | null;
  plan_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SettingsData {
  user: UserProfile;
  focusLength: FocusLength;
  breakLength: BreakLength;
  suggestRestAfterLongSessions: boolean;
  restAfterMinutes: number;
  attentionCheck: {
    useCamera: boolean;
    sensitivity: AttentionSensitivity;
  };
  distractingSites: {
    pauseBeforeOpening: boolean;
    sites: string[];
  };
  reminders: {
    softChime: boolean;
    shortTextMessage: boolean;
    escalateIfDrifting: boolean;
    remindAfterSec: number;
  };
}

export const DEFAULT_SETTINGS_DATA: SettingsData = {
  user: {
    name: "Maya",
    initial: "M",
  },
  focusLength: 25,
  breakLength: 5,
  suggestRestAfterLongSessions: true,
  restAfterMinutes: 50,
  attentionCheck: {
    useCamera: true,
    sensitivity: "balanced",
  },
  distractingSites: {
    pauseBeforeOpening: true,
    sites: ["youtube.com", "instagram.com", "tiktok.com", "x.com"],
  },
  reminders: {
    softChime: true,
    shortTextMessage: true,
    escalateIfDrifting: true,
    remindAfterSec: 20,
  },
};

// --- Tasks (TodoList.tsx) ---

export type TodoFilterCategory = "upcoming" | "today" | "overdue" | "done";

export interface TodoTaskItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  focusMinutes: number;
  breakMinutes: number;
  notifyWhenDistracted: boolean;
  description?: string;
  done?: boolean;
  coverImage?: string;
}

// --- Telemetry & Insights (ai/focusTelemetry.ts & Insights.tsx) ---

export type AttentionState = "focused" | "zoning_out" | "distracted" | "away";

export interface AiAnalysisSample {
  id: string;
  timestamp: number;
  dateIso: string;
  dayLabel: string;
  cameraGazeScore: number;
  screenRelevance: number;
  focusScore: number;
  state: AttentionState;
  durationSec: number;
}

export interface TelemetrySampleInput extends AiAnalysisSample {
  session_id?: string | null;
  task_id?: string | null;
  event_type?: string | null;
  domain?: string | null;
  user_feedback?: string | null;
  metadata?: Record<string, unknown>;
}

export interface StoredTelemetrySample extends TelemetrySampleInput {
  dbId?: string;
}

export type InsightRange = "day" | "week" | "month";
export type DistractionCategory = "gaze" | "site" | "posture" | "fatigue";

export interface FocusHourPoint {
  hour: string;
  minutes: number;
}

export interface DistractionItem {
  id: string;
  label: string;
  count: number;
  category: DistractionCategory;
  percent?: number;
}

export interface AiSuggestionItem {
  id: string;
  title: string;
  description: string;
  highlighted?: boolean;
}

export interface InsightsData {
  range: InsightRange;
  seriesByRange: Record<InsightRange, FocusHourPoint[]>;
  peakBadgeText?: string;
  summaryHighlight?: string;
  summaryNote?: string;
  totalDrifts: number;
  driftWindowLabel: string;
  distractions: DistractionItem[];
  distractionFootnote?: string;
  badgeText?: string;
  suggestions: AiSuggestionItem[];
  computeSourceLabel?: string;
  computeFooterText?: string;
}

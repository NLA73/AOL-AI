export type NudgeLevel = 1 | 2 | 3;

export type NudgeAction =
  | "dismiss" // Close / "I'm here" / "Back to it"
  | "studying" // "I was studying" (false alarm)
  | "snooze" // Snooze 5m
  | "break" // Take 5m break
  | "resume" // Resume focus now (firm warning)
  | "end" // End session
  | "avoided" // User backed out of a distracting site
  | "continued"; // User opened a distracting site anyway (counts as a drift)

export interface NudgePayload {
  id: string;
  level: NudgeLevel;
  /** "camera" = timer paused because no face is visible */
  /** "rest" = suggestion after a long stretch of focus */
  kind?: "camera" | "rest";
  title: string;
  body: string;
  /** mm:ss left in the session at the moment the nudge fired */
  remainingLabel: string;
  driftCount: number;
  maxDrifts: number;
  createdAt: number;
}

export interface NudgeActionMessage {
  id: string;
  nudgeId: string;
  action: NudgeAction;
  host?: string;
  at: number;
}

export const NUDGE_KEYS = {
  nudge: "anchorpoint.nudge.v1",
  action: "anchorpoint.nudgeAction.v1",
} as const;

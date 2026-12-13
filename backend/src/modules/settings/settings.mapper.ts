import {
  DEFAULT_SETTINGS_DATA,
  type AttentionSensitivity,
  type BreakLength,
  type FocusLength,
  type SettingsData,
  type UserProfile,
} from "../../types/domain.js";

export interface UserSettingsRow {
  user_id: string;
  focus_length: number;
  break_length: number;
  suggest_rest_after_long_sessions: boolean;
  rest_after_minutes: number;
  attention_use_camera: boolean;
  attention_sensitivity: AttentionSensitivity;
  distracting_pause_before_opening: boolean;
  distracting_sites: string[];
  reminder_soft_chime: boolean;
  reminder_short_text_message: boolean;
  reminder_escalate_if_drifting: boolean;
  reminder_remind_after_sec: number;
}

export const SETTINGS_SELECT_COLUMNS =
  "user_id, focus_length, break_length, suggest_rest_after_long_sessions, rest_after_minutes, attention_use_camera, attention_sensitivity, distracting_pause_before_opening, distracting_sites, reminder_soft_chime, reminder_short_text_message, reminder_escalate_if_drifting, reminder_remind_after_sec";

function coerceFocusLength(val: number): FocusLength {
  return val === 15 || val === 25 || val === 35 || val === 45
    ? val
    : DEFAULT_SETTINGS_DATA.focusLength;
}

function coerceBreakLength(val: number): BreakLength {
  return val === 5 || val === 10 || val === 15
    ? val
    : DEFAULT_SETTINGS_DATA.breakLength;
}

export function toSettingsData(
  row: UserSettingsRow,
  user: UserProfile,
): SettingsData {
  return {
    user: {
      name: user.name,
      initial: user.initial,
    },
    focusLength: coerceFocusLength(row.focus_length),
    breakLength: coerceBreakLength(row.break_length),
    suggestRestAfterLongSessions: Boolean(row.suggest_rest_after_long_sessions),
    restAfterMinutes: row.rest_after_minutes,
    attentionCheck: {
      useCamera: Boolean(row.attention_use_camera),
      sensitivity: row.attention_sensitivity,
    },
    distractingSites: {
      pauseBeforeOpening: Boolean(row.distracting_pause_before_opening),
      sites: Array.isArray(row.distracting_sites)
        ? row.distracting_sites
        : [...DEFAULT_SETTINGS_DATA.distractingSites.sites],
    },
    reminders: {
      softChime: Boolean(row.reminder_soft_chime),
      shortTextMessage: Boolean(row.reminder_short_text_message),
      escalateIfDrifting: Boolean(row.reminder_escalate_if_drifting),
      remindAfterSec: row.reminder_remind_after_sec,
    },
  };
}

export function toUserSettingsRow(
  userId: string,
  settings: SettingsData,
): UserSettingsRow {
  return {
    user_id: userId,
    focus_length: settings.focusLength,
    break_length: settings.breakLength,
    suggest_rest_after_long_sessions: settings.suggestRestAfterLongSessions,
    rest_after_minutes: settings.restAfterMinutes,
    attention_use_camera: settings.attentionCheck.useCamera,
    attention_sensitivity: settings.attentionCheck.sensitivity,
    distracting_pause_before_opening:
      settings.distractingSites.pauseBeforeOpening,
    distracting_sites: settings.distractingSites.sites,
    reminder_soft_chime: settings.reminders.softChime,
    reminder_short_text_message: settings.reminders.shortTextMessage,
    reminder_escalate_if_drifting: settings.reminders.escalateIfDrifting,
    reminder_remind_after_sec: settings.reminders.remindAfterSec,
  };
}

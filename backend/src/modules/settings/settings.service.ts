import type { SupabaseClient } from "@supabase/supabase-js";
import { mapSupabaseError } from "../../lib/errors.js";
import { deriveInitial } from "../../middleware/auth.js";
import {
  DEFAULT_SETTINGS_DATA,
  type ProfileResponse,
  type SettingsData,
  type UserProfile,
} from "../../types/domain.js";
import {
  SETTINGS_SELECT_COLUMNS,
  toSettingsData,
  toUserSettingsRow,
  type UserSettingsRow,
} from "./settings.mapper.js";
import type {
  PatchSettingsInput,
  PutSettingsInput,
} from "./settings.schemas.js";

async function ensureSettingsRow(
  userClient: SupabaseClient,
  userId: string,
): Promise<UserSettingsRow> {
  const { data: existing, error: fetchError } = await userClient
    .from("user_settings")
    .select(SETTINGS_SELECT_COLUMNS)
    .eq("user_id", userId)
    .maybeSingle<UserSettingsRow>();

  if (fetchError) {
    throw mapSupabaseError(fetchError, "Failed to load user settings");
  }

  if (existing) {
    return existing;
  }

  const defaultRow = toUserSettingsRow(userId, DEFAULT_SETTINGS_DATA);
  const { data: created, error: createError } = await userClient
    .from("user_settings")
    .upsert(defaultRow, { onConflict: "user_id" })
    .select(SETTINGS_SELECT_COLUMNS)
    .single<UserSettingsRow>();

  if (createError || !created) {
    throw mapSupabaseError(createError, "Failed to initialize user settings");
  }

  return created;
}

async function syncProfileUser(
  userClient: SupabaseClient,
  userId: string,
  user: UserProfile,
): Promise<UserProfile> {
  const cleanName = user.name.trim() || "User";
  const cleanInitial = deriveInitial(cleanName, user.initial);

  const { data, error } = await userClient
    .from("profiles")
    .update({
      name: cleanName,
      initial: cleanInitial,
    })
    .eq("id", userId)
    .select("name, initial")
    .single<UserProfile>();

  if (error || !data) {
    throw mapSupabaseError(error, "Failed to sync user profile");
  }

  return data;
}

export async function getUserSettings(
  userClient: SupabaseClient,
  profile: ProfileResponse,
): Promise<SettingsData> {
  const row = await ensureSettingsRow(userClient, profile.id);
  return toSettingsData(row, {
    name: profile.name,
    initial: profile.initial,
  });
}

export async function replaceUserSettings(
  userClient: SupabaseClient,
  profile: ProfileResponse,
  input: PutSettingsInput,
): Promise<SettingsData> {
  const syncedUser = await syncProfileUser(userClient, profile.id, input.user);
  const fullSettings: SettingsData = {
    ...input,
    user: syncedUser,
  };

  const rowToSave = toUserSettingsRow(profile.id, fullSettings);
  const { data, error } = await userClient
    .from("user_settings")
    .upsert(rowToSave, { onConflict: "user_id" })
    .select(SETTINGS_SELECT_COLUMNS)
    .single<UserSettingsRow>();

  if (error || !data) {
    throw mapSupabaseError(error, "Failed to save user settings");
  }

  return toSettingsData(data, syncedUser);
}

export async function patchUserSettings(
  userClient: SupabaseClient,
  profile: ProfileResponse,
  patch: PatchSettingsInput,
): Promise<SettingsData> {
  const current = await getUserSettings(userClient, profile);

  let nextUser: UserProfile = current.user;
  if (patch.user) {
    const mergedName = patch.user.name ?? current.user.name;
    const mergedInitial =
      patch.user.initial !== undefined
        ? deriveInitial(mergedName, patch.user.initial)
        : deriveInitial(mergedName, current.user.initial);
    nextUser = await syncProfileUser(userClient, profile.id, {
      name: mergedName,
      initial: mergedInitial,
    });
  }

  const merged: SettingsData = {
    user: nextUser,
    focusLength: patch.focusLength ?? current.focusLength,
    breakLength: patch.breakLength ?? current.breakLength,
    suggestRestAfterLongSessions:
      patch.suggestRestAfterLongSessions ??
      current.suggestRestAfterLongSessions,
    restAfterMinutes: patch.restAfterMinutes ?? current.restAfterMinutes,
    attentionCheck: {
      useCamera:
        patch.attentionCheck?.useCamera ?? current.attentionCheck.useCamera,
      sensitivity:
        patch.attentionCheck?.sensitivity ?? current.attentionCheck.sensitivity,
    },
    distractingSites: {
      pauseBeforeOpening:
        patch.distractingSites?.pauseBeforeOpening ??
        current.distractingSites.pauseBeforeOpening,
      sites: patch.distractingSites?.sites ?? current.distractingSites.sites,
    },
    reminders: {
      softChime: patch.reminders?.softChime ?? current.reminders.softChime,
      shortTextMessage:
        patch.reminders?.shortTextMessage ?? current.reminders.shortTextMessage,
      escalateIfDrifting:
        patch.reminders?.escalateIfDrifting ??
        current.reminders.escalateIfDrifting,
      remindAfterSec:
        patch.reminders?.remindAfterSec ?? current.reminders.remindAfterSec,
    },
  };

  const rowToSave = toUserSettingsRow(profile.id, merged);
  const { data, error } = await userClient
    .from("user_settings")
    .upsert(rowToSave, { onConflict: "user_id" })
    .select(SETTINGS_SELECT_COLUMNS)
    .single<UserSettingsRow>();

  if (error || !data) {
    throw mapSupabaseError(error, "Failed to update user settings");
  }

  return toSettingsData(data, nextUser);
}

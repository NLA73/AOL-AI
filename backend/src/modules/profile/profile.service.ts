import type { SupabaseClient } from "@supabase/supabase-js";
import { mapSupabaseError } from "../../lib/errors.js";
import { deriveInitial } from "../../middleware/auth.js";
import type { ProfileResponse } from "../../types/domain.js";
import type { PatchMeInput } from "./profile.schemas.js";

const PROFILE_COLUMNS =
  "id, email, name, initial, plan_tier, billing_customer_id, plan_expires_at, created_at, updated_at";

export async function updateUserProfile(
  userClient: SupabaseClient,
  userId: string,
  current: ProfileResponse,
  patch: PatchMeInput,
): Promise<ProfileResponse> {
  const nextName =
    patch.name !== undefined ? patch.name.trim() || "User" : current.name;
  const nextInitial =
    patch.initial !== undefined
      ? deriveInitial(nextName, patch.initial)
      : patch.name !== undefined &&
          current.initial === deriveInitial(current.name)
        ? deriveInitial(nextName)
        : current.initial;

  const { data, error } = await userClient
    .from("profiles")
    .update({
      name: nextName,
      initial: nextInitial,
    })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single<ProfileResponse>();

  if (error || !data) {
    throw mapSupabaseError(error, "Failed to update user profile");
  }

  return data;
}

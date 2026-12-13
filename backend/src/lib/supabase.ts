import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppEnv } from "../config/env.js";

export interface SupabaseClients {
  /** Public anon client for auth flows (signup/login/refresh/getUser). */
  anon: SupabaseClient;
  /** Service-role client for billing webhooks and admin provisioning only. */
  admin: SupabaseClient;
  /** Creates a per-request client carrying the user's JWT so PostgreSQL RLS applies. */
  forUser: (accessToken: string) => SupabaseClient;
}

export function createSupabaseClients(config: AppEnv): SupabaseClients {
  const clientOptions = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  };

  const anon = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_ANON_KEY,
    clientOptions,
  );

  const admin = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_SERVICE_ROLE_KEY,
    clientOptions,
  );

  const forUser = (accessToken: string): SupabaseClient =>
    createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      ...clientOptions,
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });

  return { anon, admin, forUser };
}

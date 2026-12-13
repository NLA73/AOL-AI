import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProfileResponse } from "./domain.js";

export interface AuthenticatedUser {
  id: string;
  email: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      profile?: ProfileResponse;
      accessToken?: string;
      supabase?: SupabaseClient;
      rawBody?: Buffer;
    }
  }
}

export {};

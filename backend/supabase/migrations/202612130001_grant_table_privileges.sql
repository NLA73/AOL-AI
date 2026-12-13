-- 004: Explicit table-level privileges for Supabase authenticated and service_role roles
-- Required alongside Row-Level Security (RLS) policies in PostgreSQL.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- profiles (RLS restricts rows to auth.uid() = id; trigger blocks billing column self-updates)
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

-- tasks (RLS restricts rows to auth.uid() = user_id)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tasks TO authenticated;
GRANT ALL ON TABLE public.tasks TO service_role;

-- user_settings (RLS restricts rows to auth.uid() = user_id)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_settings TO authenticated;
GRANT ALL ON TABLE public.user_settings TO service_role;

-- telemetry_samples (RLS restricts rows to auth.uid() = user_id)
GRANT SELECT, INSERT, DELETE ON TABLE public.telemetry_samples TO authenticated;
GRANT ALL ON TABLE public.telemetry_samples TO service_role;

-- billing_webhook_events (strictly service_role only)
REVOKE ALL ON TABLE public.billing_webhook_events FROM anon, authenticated;
GRANT ALL ON TABLE public.billing_webhook_events TO service_role;

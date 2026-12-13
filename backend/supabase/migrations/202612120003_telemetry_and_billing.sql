-- 003: Flexible Telemetry Samples (AiAnalysisSample + optional fields + JSONB) and Billing Webhook Events

CREATE TABLE IF NOT EXISTS public.telemetry_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_sample_id TEXT NOT NULL,
  sample_timestamp BIGINT NOT NULL CHECK (sample_timestamp > 0),
  date_iso DATE NOT NULL,
  day_label TEXT NOT NULL,
  camera_gaze_score SMALLINT NOT NULL CHECK (camera_gaze_score BETWEEN 0 AND 100),
  screen_relevance SMALLINT NOT NULL CHECK (screen_relevance BETWEEN 0 AND 100),
  focus_score SMALLINT NOT NULL CHECK (focus_score BETWEEN 0 AND 100),
  state TEXT NOT NULL CHECK (state IN ('focused', 'zoning_out', 'distracted', 'away')),
  duration_sec REAL NOT NULL CHECK (duration_sec >= 0),
  -- Optional extensible fields for richer session/task/domain/feedback tracking
  session_id TEXT,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL DEFAULT 'sample',
  domain TEXT,
  user_feedback TEXT,
  -- Flexible JSONB payload so AI model outputs can evolve without schema rewrites
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_telemetry_user_client_sample UNIQUE (user_id, client_sample_id)
);

CREATE INDEX IF NOT EXISTS idx_telemetry_user_ts
  ON public.telemetry_samples (user_id, sample_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_telemetry_user_date
  ON public.telemetry_samples (user_id, date_iso DESC);

CREATE INDEX IF NOT EXISTS idx_telemetry_user_session
  ON public.telemetry_samples (user_id, session_id)
  WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_telemetry_user_task
  ON public.telemetry_samples (user_id, task_id)
  WHERE task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_telemetry_metadata_gin
  ON public.telemetry_samples
  USING GIN (metadata);

ALTER TABLE public.telemetry_samples ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own telemetry" ON public.telemetry_samples;
CREATE POLICY "Users can view their own telemetry"
  ON public.telemetry_samples
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own telemetry" ON public.telemetry_samples;
CREATE POLICY "Users can insert their own telemetry"
  ON public.telemetry_samples
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own telemetry" ON public.telemetry_samples;
CREATE POLICY "Users can delete their own telemetry"
  ON public.telemetry_samples
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Billing webhook idempotency & audit log (service_role only)
CREATE TABLE IF NOT EXISTS public.billing_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_webhook_events_user
  ON public.billing_webhook_events (user_id, processed_at DESC);

ALTER TABLE public.billing_webhook_events ENABLE ROW LEVEL SECURITY;
-- Intentionally no policies for anon/authenticated: only service_role can read/write billing events.

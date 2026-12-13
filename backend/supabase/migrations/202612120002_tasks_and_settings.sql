-- 002: Tasks (TodoTaskItem) and User Settings (SettingsData)

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) > 0),
  description TEXT,
  date DATE NOT NULL,
  start_time TEXT NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time TEXT NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  focus_minutes INTEGER NOT NULL CHECK (focus_minutes >= 1),
  break_minutes INTEGER NOT NULL DEFAULT 5 CHECK (break_minutes BETWEEN 1 AND 120),
  notify_when_distracted BOOLEAN NOT NULL DEFAULT true,
  done BOOLEAN NOT NULL DEFAULT false,
  cover_image TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tasks_end_after_start CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_date_start
  ON public.tasks (user_id, date, start_time);

CREATE INDEX IF NOT EXISTS idx_tasks_user_done
  ON public.tasks (user_id, done);

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own tasks" ON public.tasks;
CREATE POLICY "Users can manage their own tasks"
  ON public.tasks
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- User settings matching SettingsData in frontend/AnchorPoint/src/Settings.tsx
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  focus_length SMALLINT NOT NULL DEFAULT 25 CHECK (focus_length IN (15, 25, 35, 45)),
  break_length SMALLINT NOT NULL DEFAULT 5 CHECK (break_length IN (5, 10, 15)),
  suggest_rest_after_long_sessions BOOLEAN NOT NULL DEFAULT true,
  rest_after_minutes INTEGER NOT NULL DEFAULT 50 CHECK (rest_after_minutes BETWEEN 1 AND 240),
  attention_use_camera BOOLEAN NOT NULL DEFAULT true,
  attention_sensitivity TEXT NOT NULL DEFAULT 'balanced' CHECK (attention_sensitivity IN ('relaxed', 'balanced', 'sensitive')),
  distracting_pause_before_opening BOOLEAN NOT NULL DEFAULT true,
  distracting_sites TEXT[] NOT NULL DEFAULT ARRAY['youtube.com', 'instagram.com', 'tiktok.com', 'x.com']::TEXT[],
  reminder_soft_chime BOOLEAN NOT NULL DEFAULT true,
  reminder_short_text_message BOOLEAN NOT NULL DEFAULT true,
  reminder_escalate_if_drifting BOOLEAN NOT NULL DEFAULT true,
  reminder_remind_after_sec INTEGER NOT NULL DEFAULT 20 CHECK (reminder_remind_after_sec BETWEEN 10 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision default settings when a profile is created
CREATE OR REPLACE FUNCTION public.handle_new_profile_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_created_settings ON public.profiles;
CREATE TRIGGER on_profile_created_settings
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_profile_settings();

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own settings" ON public.user_settings;
CREATE POLICY "Users can manage their own settings"
  ON public.user_settings
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

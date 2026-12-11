import { useMemo, type ReactNode } from "react";
import { Dot, SMOOTH_TRANSITION, type NavKey } from "./Shell";
import type { TodoTaskItem } from "./TodoList";

export interface PopupSettingsLike {
  user?: { name: string; initial: string };
  attentionCheck?: boolean;
  pauseOnDistractingSites?: boolean;
  fiveSecondPause?: boolean;
  brownNoise?: boolean;
  nudgesAvoided?: number;
  [key: string]: unknown;
}

export interface PopUpProps {
  user: { name: string; initial: string };
  tasks: TodoTaskItem[];
  currentTask?: TodoTaskItem | null;
  noTaskLabel?: string;
  settings?: PopupSettingsLike;
  activeTaskId?: string | null;
  phase?: "focus" | "break";
  running: boolean;
  remainingSeconds: number;
  totalSeconds?: number;
  nudgesAvoided?: number;
  onToggleRunning: () => void;
  onTakeBreak: () => void;
  onEndSession: () => void;
  onToggleSetting: (
    key: "attentionCheck" | "fiveSecondPause" | "brownNoise",
    nextValue: boolean,
  ) => void;
  onOpenDashboard: () => void;
  onOpenSettings?: () => void;
}

const fmtMMSS = (s: number) => {
  const safe = Math.max(0, Math.floor(s));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const fmtFocusToday = (minutes: number) => {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h <= 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border p-0.5 ${SMOOTH_TRANSITION} ${
        checked
          ? "border-accent/60 bg-accent/85"
          : "border-white/15 bg-white/12"
      }`}
    >
      <span
        className={`size-3.5 rounded-full bg-[#061112] shadow transition-transform duration-200 ${
          checked ? "translate-x-4" : "translate-x-0 bg-zinc-200"
        }`}
      />
    </button>
  );
}

function SettingToggleRow({
  icon,
  title,
  checked,
  onChange,
}: {
  icon: ReactNode;
  title: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2.5 px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-5 shrink-0 items-center justify-center text-accent">
          {icon}
        </span>
        <span className="truncate text-[0.6875rem] font-medium text-zinc-100">
          {title}
        </span>
      </div>
      <ToggleSwitch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export default function PopUp({
  tasks,
  currentTask,
  noTaskLabel = "No Task",
  settings,
  activeTaskId,
  phase = "focus",
  running,
  remainingSeconds,
  totalSeconds,
  nudgesAvoided,
  onToggleRunning,
  onTakeBreak,
  onEndSession,
  onToggleSetting,
  onOpenDashboard,
  onOpenSettings,
}: PopUpProps) {
  const resolvedTask = useMemo(() => {
    if (currentTask !== undefined) {
      return currentTask;
    }
    if (activeTaskId) {
      return tasks.find((t) => t.id === activeTaskId) ?? null;
    }
    return null;
  }, [currentTask, tasks, activeTaskId]);

  const focusTodayMinutes = useMemo(() => {
    const completedMins = tasks
      .filter((t) => Boolean(t.done))
      .reduce((acc, t) => acc + Math.max(1, Number(t.focusMinutes) || 0), 0);
    if (completedMins > 0) return completedMins;
    const activeMins = tasks
      .filter((t) => !t.done)
      .reduce((acc, t) => acc + Math.max(1, Number(t.focusMinutes) || 0), 0);
    return activeMins > 0 ? activeMins : 105;
  }, [tasks]);

  const resolvedTotalSeconds = useMemo(() => {
    if (typeof totalSeconds === "number" && totalSeconds > 0) {
      return totalSeconds;
    }
    const baseMins =
      phase === "break"
        ? Math.max(1, Number(resolvedTask?.breakMinutes) || 5)
        : Math.max(1, Number(resolvedTask?.focusMinutes) || 25);
    return baseMins * 60;
  }, [totalSeconds, phase, resolvedTask]);

  const progressRatio = useMemo(() => {
    if (resolvedTotalSeconds <= 0) return 0;
    return Math.max(0, Math.min(1, remainingSeconds / resolvedTotalSeconds));
  }, [remainingSeconds, resolvedTotalSeconds]);

  const attentionEnabled = Boolean(
    settings?.attentionCheck ?? resolvedTask?.notifyWhenDistracted ?? true,
  );
  const fiveSecPauseEnabled = Boolean(
    settings?.fiveSecondPause ?? settings?.pauseOnDistractingSites ?? true,
  );
  const brownNoiseEnabled = Boolean(settings?.brownNoise ?? false);

  const avoidedCount =
    typeof nudgesAvoided === "number"
      ? nudgesAvoided
      : typeof settings?.nudgesAvoided === "number"
        ? settings.nudgesAvoided
        : tasks.filter((t) => t.notifyWhenDistracted).length;

  const focusScorePercent = useMemo(() => {
    if (attentionEnabled && fiveSecPauseEnabled) return 92;
    if (attentionEnabled || fiveSecPauseEnabled) return 86;
    return 78;
  }, [attentionEnabled, fiveSecPauseEnabled]);

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  const breakMinutesLabel = Math.max(
    1,
    Number(resolvedTask?.breakMinutes) || 5,
  );

  return (
    <div className="w-[340px] max-w-full rounded-2xl border border-white/10 bg-[#071011] p-3 text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,.65)]">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-accent/45 bg-transparent p-1">
            <img
              src="./Logo.png"
              alt="AnchorPoint logo"
              className="size-full object-contain"
            />
          </div>
          <span className="truncate text-[0.8125rem] font-semibold tracking-tight text-zinc-100">
            AnchorPoint
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold ${
              running
                ? "border-accent/45 bg-accent/14 text-accent"
                : "border-white/12 bg-white/[0.05] text-zinc-300"
            }`}
          >
            <Dot on={running} />
            {phase === "break" ? "On break" : running ? "In session" : "Ready"}
          </span>

          <button
            type="button"
            onClick={onOpenSettings ?? onOpenDashboard}
            aria-label="Open Settings"
            title="Settings"
            className={`flex size-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[0.75rem] text-zinc-300 hover:border-accent/45 hover:bg-accent/15 hover:text-accent ${SMOOTH_TRANSITION}`}
          >
            ⚙
          </button>
        </div>
      </header>

      <section className="rounded-2xl border border-white/8 bg-[#0b1516] p-3.5">
        <div className="flex items-center justify-between gap-2 text-[0.5625rem] font-semibold tracking-wider">
          <span className="uppercase text-muted">
            {phase === "break" ? "BREAK SESSION" : "FOCUSING ON"}
          </span>
          <span className="inline-flex items-center gap-1 text-lime-400">
            <span>💧</span>
            <span>{focusScorePercent}% focus</span>
          </span>
        </div>

        <h2 className="mt-1 truncate text-[0.8125rem] font-semibold text-zinc-100">
          {resolvedTask ? resolvedTask.title : noTaskLabel}
        </h2>

        <div className="my-3 flex items-center justify-center">
          <div className="relative grid size-36 place-items-center">
            <svg
              viewBox="0 0 132 132"
              className="size-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="66"
                cy="66"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="5"
              />
              <circle
                cx="66"
                cy="66"
                r={ringRadius}
                fill="none"
                stroke={phase === "break" ? "#38bdf8" : "#2dd4bf"}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-500"
              />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <strong className="text-[1.45rem] font-bold leading-none tabular-nums text-zinc-50">
                {fmtMMSS(remainingSeconds)}
              </strong>
              <small className="mt-1.5 text-[0.625rem] text-muted">
                {phase === "break"
                  ? "Back to focus soon"
                  : `Break in ${breakMinutesLabel}m`}
              </small>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!resolvedTask && phase === "focus" && !running}
            onClick={onToggleRunning}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-[0.6875rem] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION} ${
              running
                ? "border-accent/45 bg-accent/18 text-accent hover:bg-accent/25"
                : "border-white/12 bg-white/[0.06] text-zinc-100 hover:border-accent/45 hover:text-accent"
            }`}
          >
            <span>{running ? "❚❚" : "▶"}</span>
            <span>{running ? "Pause" : "Start"}</span>
          </button>

          <button
            type="button"
            disabled={phase === "break" || !resolvedTask}
            onClick={onTakeBreak}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-[0.6875rem] font-semibold text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
          >
            <span>☕</span>
            <span>Break</span>
          </button>

          <button
            type="button"
            disabled={!resolvedTask && !running}
            onClick={onEndSession}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-[0.6875rem] font-semibold text-zinc-200 hover:border-rose-400/35 hover:bg-rose-500/12 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
          >
            <span>■</span>
            <span>End</span>
          </button>
        </div>
      </section>

      <section className="mt-2.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/8 bg-[#0b1516] px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[0.625rem] text-muted">
            <span className="text-accent">⚡</span>
            <span>Focus today</span>
          </div>
          <strong className="mt-1 block text-[0.875rem] font-semibold tabular-nums text-zinc-100">
            {fmtFocusToday(focusTodayMinutes)}
          </strong>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#0b1516] px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[0.625rem] text-muted">
            <span className="text-amber-400">🛡</span>
            <span>Nudges avoided</span>
          </div>
          <strong className="mt-1 block text-[0.875rem] font-semibold tabular-nums text-zinc-100">
            {avoidedCount} {avoidedCount === 1 ? "site" : "sites"}
          </strong>
        </div>
      </section>

      <section className="mt-2.5 divide-y divide-white/8 rounded-2xl border border-white/8 bg-[#0b1516]">
        <SettingToggleRow
          icon={<span>👁</span>}
          title="Attention check"
          checked={attentionEnabled}
          onChange={(next) => onToggleSetting("attentionCheck", next)}
        />
        <SettingToggleRow
          icon={<span>⏳</span>}
          title="5s pause on sites"
          checked={fiveSecPauseEnabled}
          onChange={(next) => onToggleSetting("fiveSecondPause", next)}
        />
        <SettingToggleRow
          icon={<span>〰</span>}
          title="Brown noise"
          checked={brownNoiseEnabled}
          onChange={(next) => onToggleSetting("brownNoise", next)}
        />
      </section>

      <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[0.5938rem] text-muted">
        <span>🔒</span>
        <span>Camera video is processed on-device only.</span>
      </p>

      <button
        type="button"
        onClick={onOpenDashboard}
        className={`mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent/35 bg-accent/14 py-2.5 text-[0.75rem] font-semibold text-accent hover:bg-accent/22 active:scale-[0.99] ${SMOOTH_TRANSITION}`}
      >
        <span>Open Dashboard</span>
        <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}

export type { NavKey };

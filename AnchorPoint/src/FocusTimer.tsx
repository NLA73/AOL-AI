import { useMemo } from "react";
import {
  AppShell,
  Dot,
  GlassCard,
  SMOOTH_TRANSITION,
  type NavKey,
} from "./Shell";
import type { TodoTaskItem } from "./TodoList";
export type { NavKey };

export type TimerMode = "free" | "task";
export type SessionPhase = "focus" | "break";

export interface FocusTimerProps {
  user: { name: string; initial: string };
  tasks: TodoTaskItem[];
  mode: TimerMode;
  phase: SessionPhase;
  selectedTaskId: string;
  customMinutes: number;
  customBreakMinutes: number;
  remainingSeconds: number;
  running: boolean;
  locked?: boolean;
  statusNote: string;
  activeNav?: NavKey;
  menuOpen?: boolean;
  onDeviceNote?: { title: string; subtitle: string };
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSignOut?: () => void;
  onModeChange: (mode: TimerMode) => void;
  onSelectTask: (taskId: string) => void;
  onCustomMinutesChange: (minutes: number) => void;
  onCustomBreakMinutesChange: (minutes: number) => void;
  onToggleRunning: () => void;
  onTakeBreak: () => void;
  onReset: () => void;
  onCompleteSession: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
const fmtHMS = (s: number) => {
  const safe = Math.max(0, Math.floor(s));
  return `${pad(Math.floor(safe / 3600))}:${pad(Math.floor((safe % 3600) / 60))}:${pad(safe % 60)}`;
};

function TimerRing({
  running,
  time,
  label,
}: {
  running: boolean;
  time: string;
  label: string;
}) {
  const motion = `motion-reduce:animate-none ${running ? "" : "[animation-play-state:paused]"}`;
  const R_IN = 98;
  const C_IN = 2 * Math.PI * R_IN;

  return (
    <div className="relative grid size-44 place-items-center">
      <div className={`absolute inset-0 animate-orbit ${motion}`}>
        <svg
          viewBox="0 0 200 200"
          className="size-full drop-shadow-[0_0_6px_rgba(255,255,255,.25)]"
          aria-hidden
        >
          <circle
            cx="100"
            cy="100"
            r="96"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle cx="100" cy="4" r="5" fill="#2dd4bf" />
        </svg>
      </div>

      <div className={`absolute inset-[14%] animate-orbit-rev ${motion}`}>
        <svg viewBox="0 0 200 200" className="size-full" aria-hidden>
          <circle
            cx="100"
            cy="100"
            r={R_IN}
            fill="none"
            stroke="rgba(255,255,255,.14)"
            strokeWidth="2"
          />
          <circle
            cx="100"
            cy="100"
            r={R_IN}
            fill="none"
            stroke="#2dd4bf"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${C_IN * 0.25} ${C_IN}`}
            transform="rotate(-90 100 100)"
          />
        </svg>
      </div>

      <div className="relative text-center" role="timer" aria-live="off">
        <div className="text-[1.6rem] font-semibold tabular-nums leading-none">
          {time}
        </div>
        <small className="mt-1.5 block text-[0.5625rem] text-muted">
          {label}
        </small>
      </div>
    </div>
  );
}

export default function FocusTimer({
  user,
  tasks,
  mode,
  phase,
  selectedTaskId,
  customMinutes,
  customBreakMinutes,
  remainingSeconds,
  running,
  locked = false,
  statusNote,
  activeNav = "timer",
  menuOpen,
  onDeviceNote,
  onMenuToggle,
  onNavigate,
  onSignOut,
  onModeChange,
  onSelectTask,
  onCustomMinutesChange,
  onCustomBreakMinutesChange,
  onToggleRunning,
  onTakeBreak,
  onReset,
  onCompleteSession,
}: FocusTimerProps) {
  const selectableTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);

  const activeTask = useMemo(
    () =>
      selectableTasks.find((t) => t.id === selectedTaskId) ??
      selectableTasks[0] ??
      null,
    [selectableTasks, selectedTaskId],
  );

  const activeMinutes = useMemo(() => {
    if (phase === "break") {
      return mode === "task"
        ? Math.max(1, activeTask?.breakMinutes ?? 5)
        : Math.max(1, Math.min(120, Number(customBreakMinutes) || 5));
    }
    return mode === "task"
      ? Math.max(1, activeTask?.focusMinutes ?? 25)
      : Math.max(1, Math.min(240, Number(customMinutes) || 25));
  }, [phase, mode, activeTask, customMinutes, customBreakMinutes]);

  const isControlsLocked = Boolean(running || locked);
  const isTakeBreakDisabled = phase === "break";

  return (
    <AppShell
      title="Focus Timer"
      user={user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onSignOut={onSignOut}
      onDeviceNote={onDeviceNote}
    >
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-3">
        <GlassCard className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[0.8125rem] font-semibold text-zinc-100">
                Focus Timer Mode
              </h2>
              <p className="text-[0.5625rem] text-muted">
                {phase === "break"
                  ? "Break sementara berjalan — tombol Take a Break dikunci sampai break habis atau di-Reset."
                  : isControlsLocked
                    ? "Timer sudah dijalankan — pengaturan dikunci sampai di-Reset."
                    : mode === "free"
                      ? "Free timer: atur durasi bebas, tidak memengaruhi persenan Task Progress."
                      : "Do task: selesaikan task dari To-Do List untuk memperbarui persenan Task Progress."}
              </p>
            </div>

            <div className="inline-flex rounded-full border border-white/10 bg-black/35 p-0.5">
              <button
                type="button"
                disabled={isControlsLocked}
                onClick={() => onModeChange("free")}
                className={`cursor-pointer rounded-full px-3 py-1 text-[0.5938rem] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${SMOOTH_TRANSITION} ${
                  mode === "free"
                    ? "bg-accent/22 text-accent"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Free Timer
              </button>
              <button
                type="button"
                disabled={isControlsLocked}
                onClick={() => onModeChange("task")}
                className={`cursor-pointer rounded-full px-3 py-1 text-[0.5938rem] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${SMOOTH_TRANSITION} ${
                  mode === "task"
                    ? "bg-accent/22 text-accent"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Do Task
              </button>
            </div>
          </div>

          {mode === "free" ? (
            <div
              className={`grid gap-2 rounded-2xl border border-white/8 bg-black/30 p-3.5 ${SMOOTH_TRANSITION} ${
                isControlsLocked ? "opacity-55" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="free-minutes-input"
                  className="text-[0.625rem] font-semibold text-zinc-200"
                >
                  Set timer duration (minutes)
                </label>
                {isControlsLocked && (
                  <span className="text-[0.5rem] font-medium text-muted">
                    Locked · Reset to edit
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="free-minutes-input"
                  type="number"
                  min={1}
                  max={240}
                  disabled={isControlsLocked}
                  value={customMinutes}
                  onChange={(e) =>
                    onCustomMinutesChange(Number(e.target.value))
                  }
                  className="w-20 rounded-xl border border-white/12 bg-black/45 px-3 py-1.5 text-[0.6875rem] font-semibold text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
                />
                {[15, 25, 45, 60].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isControlsLocked}
                    onClick={() => onCustomMinutesChange(preset)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[0.5625rem] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${SMOOTH_TRANSITION} ${
                      customMinutes === preset
                        ? "border-accent/55 bg-accent/18 text-accent"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                    }`}
                  >
                    {preset}m
                  </button>
                ))}
                <span className="ml-auto flex items-center gap-1.5 text-[0.5625rem] text-muted">
                  Break:
                  <input
                    aria-label="Break duration in minutes"
                    type="number"
                    min={1}
                    max={120}
                    disabled={isControlsLocked}
                    value={customBreakMinutes}
                    onChange={(e) =>
                      onCustomBreakMinutesChange(Number(e.target.value))
                    }
                    className="w-12 rounded-lg border border-white/12 bg-black/45 px-2 py-0.5 text-center font-semibold text-zinc-200 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  m
                </span>
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-2 rounded-2xl border border-white/8 bg-black/30 p-3.5 ${SMOOTH_TRANSITION} ${
                isControlsLocked ? "opacity-55" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="select-todo-task"
                  className="text-[0.625rem] font-semibold text-zinc-200"
                >
                  Select task from To-Do List
                </label>
                {isControlsLocked && (
                  <span className="text-[0.5rem] font-medium text-muted">
                    Locked · Reset to edit
                  </span>
                )}
              </div>
              {selectableTasks.length === 0 ? (
                <p className="text-[0.5938rem] text-muted">
                  Semua task di To-Do List sudah Done. Tambah task baru di menu
                  To-Do List.
                </p>
              ) : (
                <>
                  <select
                    id="select-todo-task"
                    disabled={isControlsLocked}
                    value={activeTask?.id ?? ""}
                    onChange={(e) => onSelectTask(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-black/45 px-3 py-2 text-[0.625rem] font-medium text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {selectableTasks.map((t) => (
                      <option key={t.id} value={t.id} className="bg-[#0b1112]">
                        {t.title} ({t.date} · {t.startTime}–{t.endTime} ·{" "}
                        {t.focusMinutes}m)
                      </option>
                    ))}
                  </select>
                  {activeTask && (
                    <div className="flex items-center justify-between text-[0.5625rem] text-muted">
                      <span>
                        Schedule:{" "}
                        <strong className="text-zinc-200">
                          {activeTask.date}
                        </strong>{" "}
                        ({activeTask.startTime}–{activeTask.endTime})
                      </span>
                      <span className="text-accent">
                        Focus: {activeTask.focusMinutes}m · Break:{" "}
                        {activeTask.breakMinutes}m ({activeMinutes}m active)
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-black/35 py-5">
            <div className="mb-3 flex items-center gap-1.5 text-[0.5938rem] text-muted">
              <Dot on={running} />
              <span>
                {phase === "break"
                  ? `Break Session (${activeMinutes}m)`
                  : mode === "free"
                    ? "Free Focus Session"
                    : activeTask
                      ? `Task: ${activeTask.title}`
                      : "No Task Selected"}
              </span>
            </div>

            <TimerRing
              running={running}
              time={fmtHMS(remainingSeconds)}
              label={phase === "break" ? "Break" : "Focus session"}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <button
              type="button"
              disabled={mode === "task" && !activeTask && phase === "focus"}
              onClick={onToggleRunning}
              className={`cursor-pointer rounded-full border border-accent/55 bg-accent/20 py-2 text-[0.625rem] font-semibold text-accent hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              {running ? "❚❚ Pause" : "▶ Start"}
            </button>

            <button
              type="button"
              disabled={isTakeBreakDisabled}
              onClick={onTakeBreak}
              className={`cursor-pointer rounded-full border border-white/10 bg-white/6 py-2 text-[0.625rem] font-semibold text-zinc-200 hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              Take a Break
            </button>

            <button
              type="button"
              onClick={onReset}
              className={`cursor-pointer rounded-full border border-white/10 bg-white/6 py-2 text-[0.625rem] font-semibold text-zinc-200 hover:bg-white/12 ${SMOOTH_TRANSITION}`}
            >
              ↻ Reset
            </button>

            <button
              type="button"
              disabled={mode === "task" && !activeTask && phase === "focus"}
              onClick={onCompleteSession}
              className={`cursor-pointer rounded-full border border-white/12 bg-white/8 py-2 text-[0.625rem] font-semibold text-zinc-100 hover:border-accent/45 hover:bg-accent/15 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              {phase === "break"
                ? "✓ End Break"
                : mode === "task"
                  ? "✓ Complete Task"
                  : "✓ Finish"}
            </button>
          </div>

          {statusNote && (
            <p className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-[0.5625rem] text-accent">
              {statusNote}
            </p>
          )}
        </GlassCard>
      </main>
    </AppShell>
  );
}

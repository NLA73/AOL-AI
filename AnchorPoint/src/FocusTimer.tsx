import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppShell,
  Dot,
  GlassCard,
  GlassModal,
  ROUND_BTN,
  SMOOTH_TRANSITION,
  type NavKey,
} from "./Shell";
import type {
  AttentionState,
  CameraStatus,
  DistractionReason,
  SessionSummary,
} from "./ai/attentionTypes";
import { DISTRACTION_REASON_LABELS } from "./ai/useAttentionMonitor";
import type { TodoTaskItem } from "./TodoList";
export type { NavKey };

export type TimerMode = "free" | "task";
export type SessionPhase = "focus" | "break";

export interface FocusTimerAIProps {
  attentionState: AttentionState;
  cameraStatus: CameraStatus;
  distractionCount: number;
  lastDistractionReason: DistractionReason | null;
  audioMuted: boolean;
  canInspectTabs?: boolean;
  error: string | null;
  attachPreviewVideo: (el: HTMLVideoElement | null) => void;
  onToggleAudioMute: () => void;
}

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
  aiMonitor?: FocusTimerAIProps;
  sessionSummary?: SessionSummary | null;
  onDismissSummary?: () => void;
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
  aiMonitor,
  sessionSummary,
  onDismissSummary,
}: FocusTimerProps) {
  const [showCameraPreview, setShowCameraPreview] = useState(false);
  const selectableTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);

  const activeTask = useMemo(
    () =>
      selectableTasks.find((t) => t.id === selectedTaskId) ??
      selectableTasks[0] ??
      null,
    [selectableTasks, selectedTaskId],
  );

  // Halaman ini selalu Free Timer. Kalau sesi task dari Home sedang berjalan atau terjeda,
  // Free Timer dikunci: tidak ikut jalan, tidak ikut ter-set, dan tidak bisa di-play.
  const isFree = mode === "free";
  const blockedByTask = !isFree && Boolean(running || locked);
  const viewPhase: SessionPhase = isFree ? phase : "focus";
  const viewRunning = isFree && running;
  const viewSeconds = isFree
    ? remainingSeconds
    : Math.max(1, Math.min(240, Number(customMinutes) || 25)) * 60;

  // Timer menganggur tapi masih bermode "task" (mis. baru dari Home): saat tombol ditekan,
  // pindah dulu ke mode free, baru jalankan aksinya. Jadi Free Timer tetap bisa dipakai
  // walau tidak ada task sama sekali, dan tidak pernah memulai sesi task.
  type TimerAction =
    | "onToggleRunning"
    | "onTakeBreak"
    | "onReset"
    | "onCompleteSession";
  const latest = useRef({
    onModeChange,
    onToggleRunning,
    onTakeBreak,
    onReset,
    onCompleteSession,
  });
  latest.current = {
    onModeChange,
    onToggleRunning,
    onTakeBreak,
    onReset,
    onCompleteSession,
  };
  const pendingAction = useRef<TimerAction | null>(null);

  const runAsFree = (action: TimerAction) => {
    if (!isFree && !running && !locked) {
      pendingAction.current = action;
      latest.current.onModeChange("free");
      window.setTimeout(() => {
        pendingAction.current = null; // batalkan kalau mode tidak jadi berubah
      }, 500);
      return;
    }
    latest.current[action]();
  };

  useEffect(() => {
    if (mode === "free" && pendingAction.current) {
      const action = pendingAction.current;
      pendingAction.current = null;
      latest.current[action]();
    }
  }, [mode]);

  const activeMinutes = useMemo(
    () =>
      viewPhase === "break"
        ? Math.max(1, Math.min(120, Number(customBreakMinutes) || 5))
        : Math.max(1, Math.min(240, Number(customMinutes) || 25)),
    [viewPhase, customMinutes, customBreakMinutes],
  );

  const isControlsLocked = Boolean(running || locked);
  const isTakeBreakDisabled = blockedByTask || viewPhase === "break";

  return (
    <AppShell
      title="Free Timer"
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
                Free Timer
              </h2>
              <p className="text-[0.5625rem] text-muted">
                {blockedByTask
                  ? "A task session is running on Home. Free Timer is unavailable until it finishes or is reset."
                  : viewPhase === "break"
                    ? "Break in progress — Take a Break is locked until the break ends or is reset."
                    : isControlsLocked
                      ? "Timer is running — settings are locked until reset."
                      : "Free timer: set any duration. It doesn't affect Task Progress."}
              </p>
            </div>
          </div>

          {true ? (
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
                  All tasks in To-Do List are done. Add a new task in To-Do
                  List.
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
              <Dot on={viewRunning} />
              <span>
                {blockedByTask
                  ? "Task session is running on Home"
                  : viewPhase === "break"
                    ? `Break Session (${activeMinutes}m)`
                    : isFree && (running || locked)
                      ? "Free Focus Session"
                      : "Free Timer · Ready"}
              </span>
            </div>

            <TimerRing
              running={viewRunning}
              time={fmtHMS(viewSeconds)}
              label={viewPhase === "break" ? "Break" : "Focus session"}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <button
              type="button"
              disabled={blockedByTask}
              onClick={() => runAsFree("onToggleRunning")}
              className={`cursor-pointer rounded-full border border-accent/55 bg-accent/20 py-2 text-[0.625rem] font-semibold text-accent hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              {viewRunning ? "❚❚ Pause" : "▶ Start"}
            </button>

            <button
              type="button"
              disabled={isTakeBreakDisabled}
              onClick={() => runAsFree("onTakeBreak")}
              className={`cursor-pointer rounded-full border border-white/10 bg-white/6 py-2 text-[0.625rem] font-semibold text-zinc-200 hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              Take a Break
            </button>

            <button
              type="button"
              disabled={blockedByTask}
              onClick={() => runAsFree("onReset")}
              className={`cursor-pointer rounded-full border border-white/10 bg-white/6 py-2 text-[0.625rem] font-semibold text-zinc-200 hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              ↻ Reset
            </button>

            <button
              type="button"
              disabled={blockedByTask}
              onClick={() => runAsFree("onCompleteSession")}
              className={`cursor-pointer rounded-full border border-white/12 bg-white/8 py-2 text-[0.625rem] font-semibold text-zinc-100 hover:border-accent/45 hover:bg-accent/15 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
            >
              {viewPhase === "break" ? "✓ End Break" : "✓ Finish"}
            </button>
          </div>

          {blockedByTask && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-[0.5625rem] text-amber-200">
              <span>
                A task session is running on Home. Finish or reset it there
                before using the Free Timer.
              </span>
              <button
                type="button"
                onClick={() => onNavigate?.("home")}
                className={`cursor-pointer rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-semibold text-amber-200 hover:bg-amber-400/25 ${SMOOTH_TRANSITION}`}
              >
                Go to Home →
              </button>
            </div>
          )}

          {statusNote && !blockedByTask && (
            <p className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-[0.5625rem] text-accent">
              {statusNote}
            </p>
          )}

          {aiMonitor && !blockedByTask && (
            <div className="grid gap-2.5 rounded-2xl border border-white/8 bg-black/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.5625rem] font-semibold ${
                      aiMonitor.attentionState === "focused"
                        ? "border-accent/45 bg-accent/15 text-accent"
                        : aiMonitor.attentionState === "distracted"
                          ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
                          : aiMonitor.attentionState === "monitoring_no_camera"
                            ? "border-sky-400/40 bg-sky-400/12 text-sky-200"
                            : aiMonitor.attentionState === "monitoring"
                              ? "border-accent/35 bg-accent/10 text-zinc-200"
                              : "border-white/10 bg-white/5 text-zinc-400"
                    }`}
                  >
                    <Dot
                      on={
                        aiMonitor.attentionState === "focused" ||
                        aiMonitor.attentionState === "monitoring"
                      }
                    />
                    {aiMonitor.attentionState === "focused"
                      ? "AI: Focused"
                      : aiMonitor.attentionState === "distracted"
                        ? `AI: Distracted${
                            aiMonitor.lastDistractionReason
                              ? ` · ${DISTRACTION_REASON_LABELS[aiMonitor.lastDistractionReason]}`
                              : ""
                          }`
                        : aiMonitor.attentionState === "monitoring_no_camera"
                          ? aiMonitor.canInspectTabs
                            ? "AI: Social & Distracting Tab Guard"
                            : "AI: Web Mode (Productive Tabs Allowed)"
                          : aiMonitor.attentionState === "monitoring"
                            ? aiMonitor.cameraStatus === "requesting"
                              ? "Requesting camera access…"
                              : "AI: Starting…"
                            : "AI: Standby"}
                  </span>

                  {(running || aiMonitor.distractionCount > 0) && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[0.5625rem] font-medium text-zinc-300">
                      Distractions: {aiMonitor.distractionCount}×
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {aiMonitor.cameraStatus === "active" && (
                    <button
                      type="button"
                      onClick={() => setShowCameraPreview((prev) => !prev)}
                      className={`cursor-pointer rounded-full border border-white/12 bg-white/6 px-2.5 py-1 text-[0.5625rem] font-semibold text-zinc-200 hover:border-accent/45 hover:text-accent ${SMOOTH_TRANSITION}`}
                    >
                      {showCameraPreview ? "Hide Preview" : "Show Preview"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={aiMonitor.onToggleAudioMute}
                    aria-label={
                      aiMonitor.audioMuted
                        ? "Unmute alert sound"
                        : "Mute alert sound"
                    }
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[0.5625rem] font-semibold ${SMOOTH_TRANSITION} ${
                      aiMonitor.audioMuted
                        ? "border-rose-400/35 bg-rose-500/12 text-rose-200"
                        : "border-white/12 bg-white/6 text-zinc-200 hover:border-accent/45 hover:text-accent"
                    }`}
                  >
                    {aiMonitor.audioMuted ? "🔇 Muted" : "🔊 Sound"}
                  </button>
                </div>
              </div>

              {aiMonitor.error && (
                <p className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-[0.5625rem] text-amber-200">
                  ⚠ {aiMonitor.error}
                </p>
              )}

              {showCameraPreview && aiMonitor.cameraStatus === "active" && (
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/50 p-2.5">
                  <div className="relative h-24 w-36 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black">
                    <video
                      ref={aiMonitor.attachPreviewVideo}
                      autoPlay
                      playsInline
                      muted
                      className="size-full -scale-x-100 object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[0.4688rem] text-accent">
                      Live · On-device
                    </span>
                  </div>
                  <div className="text-[0.5625rem] leading-relaxed text-muted">
                    <b className="block text-zinc-200">
                      Camera Preview (Optional)
                    </b>
                    Face, head-pose, and blink detection run 100% locally in
                    your browser. Video is never saved or sent to any server.
                  </div>
                </div>
              )}
            </div>
          )}
        </GlassCard>
      </main>

      <GlassModal
        open={Boolean(sessionSummary)}
        onClose={() => onDismissSummary?.()}
        labelledBy="session-summary-title"
        maxWidthClass="max-w-md"
      >
        {sessionSummary && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="session-summary-title"
                  className="text-[0.875rem] font-semibold text-zinc-100"
                >
                  Focus Session Summary
                </h2>
                <p className="mt-0.5 text-[0.5625rem] text-muted">
                  Attention overview from your focus session.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDismissSummary?.()}
                aria-label="Close summary"
                className={`${ROUND_BTN} size-6 text-[0.625rem] text-zinc-300`}
              >
                ✕
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/8 bg-black/35 p-2.5 text-center">
                <small className="block text-[0.5312rem] text-muted">
                  Duration
                </small>
                <strong className="mt-0.5 block text-[0.875rem] font-semibold text-zinc-100 tabular-nums">
                  {Math.floor(sessionSummary.sessionDurationMs / 60000)}m{" "}
                  {Math.floor(
                    (sessionSummary.sessionDurationMs % 60000) / 1000,
                  )}
                  s
                </strong>
              </div>
              <div className="rounded-xl border border-white/8 bg-black/35 p-2.5 text-center">
                <small className="block text-[0.5312rem] text-muted">
                  Efficiency
                </small>
                <strong className="mt-0.5 block text-[0.875rem] font-semibold text-accent tabular-nums">
                  {sessionSummary.focusEfficiency}%
                </strong>
              </div>
              <div className="rounded-xl border border-white/8 bg-black/35 p-2.5 text-center">
                <small className="block text-[0.5312rem] text-muted">
                  Distractions
                </small>
                <strong className="mt-0.5 block text-[0.875rem] font-semibold text-amber-300 tabular-nums">
                  {sessionSummary.distractionCount}×
                </strong>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-white/8 bg-black/30 p-3">
              <div className="flex items-center justify-between text-[0.5625rem]">
                <span className="font-semibold text-zinc-200">
                  Distraction Breakdown
                </span>
                <span className="text-muted">
                  {sessionSummary.hasCamera
                    ? "Camera + Tab Detection"
                    : "Tab Detection Fallback"}
                </span>
              </div>

              {sessionSummary.distractionCount === 0 ? (
                <p className="mt-2 text-[0.5625rem] text-accent">
                  No distractions recorded during this session. Great work!
                </p>
              ) : (
                <ul className="mt-2 grid gap-1.5 text-[0.5625rem]">
                  {(
                    Object.entries(sessionSummary.breakdown) as [
                      DistractionReason,
                      number,
                    ][]
                  ).map(([reason, count]) => (
                    <li
                      key={reason}
                      className="flex items-center justify-between rounded-lg border border-white/6 bg-white/[0.03] px-2.5 py-1"
                    >
                      <span className="text-zinc-200">
                        {DISTRACTION_REASON_LABELS[reason] ?? reason}
                      </span>
                      <span className="font-semibold text-amber-300">
                        {count}×
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismissSummary?.()}
              className={`mt-3 w-full cursor-pointer rounded-xl border border-accent/55 bg-accent/20 py-2 text-[0.625rem] font-semibold text-accent hover:bg-accent/30 ${SMOOTH_TRANSITION}`}
            >
              Close Summary
            </button>
          </div>
        )}
      </GlassModal>
    </AppShell>
  );
}

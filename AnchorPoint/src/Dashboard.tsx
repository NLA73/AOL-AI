import { useEffect, useMemo, useRef } from "react";
import { AppShell, Dot, type NavKey } from "./Shell";
import type { FocusTimerAIProps, SessionPhase } from "./FocusTimer";
import type { TodoFilterCategory, TodoTaskItem } from "./TodoList";
import type { FocusHourPoint, InsightRange } from "./Insights";
export type { NavKey };

export type TagVariant = "deep" | "reading" | "quick" | "overdue";

export interface DashboardData {
  user: { name: string; initial: string };
  taskProgress: { percent: number; caption: string };
  stats: { inProgress: number; completed: number; upNext: number };
  session: {
    tag: string;
    window: string;
    title: string;
    remainingSeconds: number;
    percentLeft: number;
  };
  focus: {
    totalHours: number;
    rangeLabel: string;
    series: { day: string; value: number }[];
    peakLabel?: string;
  };
  tasks: {
    id: string;
    time: string;
    title: string;
    tag: string;
    variant: TagVariant;
    action: string;
    active?: boolean;
    cover?: string;
    description?: string;
  }[];
  reminders: {
    id: string;
    label: string;
    value: string;
    state?: "active" | "idle";
  }[];
  reminderSource: string;
  onDeviceNote?: { title: string; subtitle: string };
}

export interface DashboardProps {
  data: DashboardData;
  todoTasks?: TodoTaskItem[];
  peakHours?: Record<InsightRange, FocusHourPoint[]>;
  activeNav?: NavKey;
  menuOpen?: boolean;
  timerRunning?: boolean;
  timerLocked?: boolean;
  timerPhase?: SessionPhase;
  breakMinutes?: number;
  timerRemainingSeconds?: number;
  activeSessionTask?: TodoTaskItem | null;
  aiMonitor?: FocusTimerAIProps;
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSignOut?: () => void;
  onStartFocus?: (taskId?: string | null) => void;
  /** Pause / lanjutkan sesi yang sedang berjalan atau terjeda (mis. karena peringatan distraksi). */
  onToggleRunning?: () => void;
  onResetTimer?: () => void;
  onTakeBreak?: () => void;
  onCompleteSession?: () => void;
  onSelectTask?: (taskId: string) => void;
  onTaskAction?: (taskId: string) => void;
  onOpenTodo?: (filter: TodoFilterCategory) => void;
}

const fmtTime = (s: number) => {
  const safe = Math.max(0, Math.floor(s));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(
    safe % 60,
  ).padStart(2, "0")}`;
};

type TaskScheduleStatus = "today" | "overdue" | "upcoming";

function getTaskScheduleStatus(task: TodoTaskItem): TaskScheduleStatus {
  if (!task.date) return "today";
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(now.getDate()).padStart(2, "0")}`;
  if (task.date < todayIso) return "overdue";
  if (task.date === todayIso) {
    if (task.endTime) {
      const [hh, mm] = task.endTime.split(":").map(Number);
      if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
        const due = new Date();
        due.setHours(hh, mm, 0, 0);
        if (now.getTime() > due.getTime()) return "overdue";
      }
    }
    return "today";
  }
  return "upcoming";
}

const STATUS_BADGE_CLASS: Record<TaskScheduleStatus, string> = {
  overdue: "border-amber-400/35 bg-amber-400/15 text-amber-300",
  today: "border-sky-400/35 bg-sky-400/15 text-sky-300",
  upcoming: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
};

const STATUS_LABEL: Record<TaskScheduleStatus, string> = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming",
};

const STATUS_PRIORITY: Record<TaskScheduleStatus, number> = {
  today: 0,
  overdue: 1,
  upcoming: 2,
};

export default function Dashboard({
  data,
  todoTasks = [],
  activeNav = "home",
  menuOpen,
  timerRunning: rawTimerRunning = false,
  timerLocked: rawTimerLocked = false,
  timerPhase = "focus",
  breakMinutes = 5,
  timerRemainingSeconds,
  activeSessionTask = null,
  aiMonitor,
  onMenuToggle,
  onNavigate,
  onSignOut,
  onStartFocus,
  onToggleRunning,
  onResetTimer,
  onTakeBreak,
  onCompleteSession,
  onSelectTask,
  onTaskAction,
  onOpenTodo,
}: DashboardProps) {
  const incompleteTasks = useMemo(() => {
    const list = todoTasks.filter((t) => !t.done);
    return [...list].sort(
      (a, b) =>
        STATUS_PRIORITY[getTaskScheduleStatus(a)] -
        STATUS_PRIORITY[getTaskScheduleStatus(b)],
    );
  }, [todoTasks]);
  const doneCount = todoTasks.length - incompleteTasks.length;
  const totalCount = todoTasks.length;

  // Task terpilih sepenuhnya dikontrol oleh App (satu sumber kebenaran), jadi
  // timer dan daftar task tidak bisa lagi berbeda tampilan.
  const currentTask = useMemo(
    () =>
      activeSessionTask && !activeSessionTask.done ? activeSessionTask : null,
    [activeSessionTask],
  );

  // Saat timer aktif tapi tidak ada task sesi, yang berjalan adalah Free Timer.
  // Home tidak boleh ikut menampilkan / menjalankan timer itu.
  const sessionBusy = rawTimerRunning || rawTimerLocked;
  const freeTimerActive = sessionBusy && !activeSessionTask;
  const timerRunning = rawTimerRunning && !freeTimerActive;
  const timerLocked = rawTimerLocked && !freeTimerActive;

  // Saat Home dibuka dan timer menganggur tapi mode-nya bukan "task" (mis. baru selesai
  // memakai Free Timer): pilih task pertama supaya Home kembali ke mode task.
  // Sengaja hanya sekali saat dibuka, supaya tidak saling berebut dengan tab Free Timer.
  const onOpenState = useRef({
    activeSessionTask,
    sessionBusy,
    first: incompleteTasks[0],
    onSelectTask,
  });
  onOpenState.current = {
    activeSessionTask,
    sessionBusy,
    first: incompleteTasks[0],
    onSelectTask,
  };
  useEffect(() => {
    const {
      activeSessionTask: task,
      sessionBusy: busy,
      first,
      onSelectTask: select,
    } = onOpenState.current;
    if (task || busy || !first) return;
    select?.(first.id);
  }, []);

  const sessionTotalSeconds = useMemo(() => {
    if (timerPhase === "break") return Math.max(1, breakMinutes) * 60;
    const mins = currentTask?.focusMinutes ?? 25;
    return Math.max(1, mins) * 60;
  }, [timerPhase, breakMinutes, currentTask?.focusMinutes]);

  const displaySeconds =
    timerRemainingSeconds ??
    (activeSessionTask ? data.session.remainingSeconds : sessionTotalSeconds);

  const progress = Math.max(
    0,
    Math.min(1, displaySeconds / Math.max(1, sessionTotalSeconds)),
  );
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  // Skala bar mengikuti nilai terbesar yang ada (dalam jam), bukan minimal 1 jam,
  // supaya sesi pendek pun terlihat di grafik.
  const maxSeriesVal = Math.max(
    0.0001,
    ...data.focus.series.map((s) => s.value),
  );
  const totalFocusLabel =
    data.focus.totalHours > 0 && data.focus.totalHours < 1
      ? `${Math.max(1, Math.round(data.focus.totalHours * 60))}m`
      : `${Math.round(data.focus.totalHours * 10) / 10}h`;
  const peakDay = useMemo(() => {
    let best = data.focus.series[0]?.day ?? "Wed";
    let bestVal = -1;
    for (const s of data.focus.series) {
      if (s.value > bestVal) {
        bestVal = s.value;
        best = s.day;
      }
    }
    return best;
  }, [data.focus.series]);

  // Terjeda = sesi masih terkunci tapi timer tidak jalan (pause manual atau karena peringatan).
  const isPaused = timerLocked && !timerRunning;

  const handleMainButton = () => {
    if (timerRunning || timerLocked) {
      onToggleRunning?.();
      return;
    }
    onStartFocus?.(currentTask?.id ?? null);
  };

  const handleSelectRow = (task: TodoTaskItem) => {
    if (sessionBusy) return;
    onSelectTask?.(task.id);
  };

  return (
    <AppShell
      title="Home"
      user={data.user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onDeviceNote={data.onDeviceNote}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onSignOut={onSignOut}
    >
      <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_1.45fr]">
        {/* Left Card: Task Focus Timer */}
        <section className="flex min-h-0 flex-col justify-between rounded-2xl border border-white/8 bg-[#121616]/90 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl">
          <div className="flex items-center justify-between text-[0.6875rem]">
            <div className="flex items-center gap-2 font-semibold tracking-wider text-accent uppercase">
              <Dot on={timerRunning} />
              <span>FOCUS TIMER</span>
            </div>
            <span className="text-zinc-400">
              {doneCount} / {totalCount} tasks done today
            </span>
          </div>

          {/* Circular Timer Ring */}
          <div className="my-2 flex flex-col items-center justify-center">
            <div className="relative grid size-44 place-items-center">
              <svg
                viewBox="0 0 200 200"
                className="size-full -rotate-90"
                aria-hidden
              >
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="8"
                />
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={
                    !currentTask
                      ? "rgba(255,255,255,0.14)"
                      : timerPhase === "break"
                        ? "#fbbf24"
                        : "#2dd4bf"
                  }
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={!currentTask ? 0 : strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[0.625rem] font-semibold tracking-widest text-zinc-400 uppercase">
                  {!currentTask
                    ? "IDLE"
                    : timerPhase === "break"
                      ? "BREAK TIME"
                      : timerRunning
                        ? "FOCUSING"
                        : "UP NEXT"}
                </span>
                <span className="mt-1 font-mono text-3xl font-bold tracking-tight text-zinc-100">
                  {!currentTask ? "--:--" : fmtTime(displaySeconds)}
                </span>
                <span
                  className={`mt-1 text-[0.75rem] font-medium ${
                    !currentTask ? "text-zinc-500" : "text-accent"
                  }`}
                >
                  {!currentTask
                    ? "No session"
                    : timerPhase === "break"
                      ? `${breakMinutes} min break`
                      : `${currentTask.focusMinutes ?? 25} min session`}
                </span>
              </div>
            </div>

            <h2 className="mt-2 text-center text-base font-bold text-zinc-100">
              {currentTask ? currentTask.title : "No Task Selected"}
            </h2>
            <p className="mt-0.5 text-center text-[0.75rem] text-zinc-400">
              {freeTimerActive
                ? "Free Timer is running. Finish or reset it to start a task session."
                : !currentTask
                  ? incompleteTasks.length > 0
                    ? "Pick a task on the right to load it into the timer."
                    : "Add a task in To-Do List to start a focused session."
                  : timerRunning
                    ? "Stay locked in. AI attention check is active."
                    : isPaused
                      ? "Paused. Press Resume to continue."
                      : "Select a task on the right, then press Start."}
            </p>
          </div>

          {/* Timer Controls: Start / Pause / Resume, Break, Reset, Finish */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={!currentTask}
                onClick={handleMainButton}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-5 py-2 text-[0.8125rem] font-bold text-[#071312] shadow-[0_0_24px_rgba(45,212,191,0.28)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                <span>{timerRunning ? "❚❚" : "▶"}</span>
                <span>
                  {timerRunning ? "Pause" : isPaused ? "Resume" : "Start Focus"}
                </span>
              </button>

              <button
                type="button"
                disabled={!currentTask}
                onClick={() => onResetTimer?.()}
                title="Reset timer"
                aria-label="Reset timer"
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-white/10 bg-white/5 text-sm text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ↻
              </button>
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={!currentTask || timerPhase === "break"}
                onClick={() => onTakeBreak?.()}
                className="flex-1 cursor-pointer rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-[0.75rem] font-medium text-zinc-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Break ({breakMinutes}m)
              </button>
              <button
                type="button"
                disabled={!currentTask}
                onClick={() => onCompleteSession?.()}
                className="flex-1 cursor-pointer rounded-full border border-accent/35 bg-accent/12 px-3 py-1.5 text-[0.75rem] font-semibold text-accent transition-colors hover:bg-accent/22 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ✓ Finish Task
              </button>
            </div>

            {/* Camera Preview & Mute Toggle */}
            {aiMonitor && (
              <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/35 p-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="relative h-10 w-14 overflow-hidden rounded-lg border border-white/10 bg-black/60">
                    <video
                      ref={aiMonitor.attachPreviewVideo}
                      autoPlay
                      muted
                      playsInline
                      className="size-full object-cover"
                    />
                    {aiMonitor.cameraStatus !== "active" && (
                      <div className="absolute inset-0 grid place-items-center text-[0.5625rem] text-zinc-500">
                        📷
                      </div>
                    )}
                  </div>
                  <div className="leading-tight">
                    <div className="text-[0.75rem] font-semibold text-zinc-200">
                      {aiMonitor.cameraStatus === "active"
                        ? "Camera active"
                        : "Camera standby"}
                    </div>
                    <div className="text-[0.625rem] text-zinc-400">
                      {aiMonitor.distractionCount} drifts detected
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={aiMonitor.onToggleAudioMute}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[0.6875rem] font-semibold transition-colors ${
                    aiMonitor.audioMuted
                      ? "border-rose-400/35 bg-rose-500/12 text-rose-200"
                      : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                  }`}
                >
                  {aiMonitor.audioMuted ? "🔇 Muted" : "🔊 Sound On"}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Today's Tasks + Focus Activity */}
        <div className="flex flex-col gap-4">
          {/* Today's Tasks (Smart Task Queue) */}
          <section className="flex flex-1 flex-col rounded-2xl border border-white/8 bg-[#121616]/90 p-5 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-zinc-100">Task List</h2>
                <p className="text-[0.75rem] text-zinc-400">
                  Click any task to load it into your timer
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenTodo?.("today")}
                className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.6875rem] font-semibold text-zinc-200 transition-colors hover:bg-white/10"
              >
                View all →
              </button>
            </div>

            <div className="mt-4 grid gap-2.5">
              {incompleteTasks.length === 0 ? (
                <div className="rounded-xl border border-white/6 bg-black/25 p-6 text-center text-[0.8125rem] text-zinc-400">
                  All tasks completed! Add more in To-Do List.
                </div>
              ) : (
                incompleteTasks.slice(0, 4).map((task) => {
                  const isActive =
                    activeSessionTask?.id === task.id &&
                    (timerRunning || timerLocked);
                  const isSelected = !isActive && currentTask?.id === task.id;
                  const status = getTaskScheduleStatus(task);
                  const isLockedOut = sessionBusy && !isActive;

                  return (
                    <div
                      key={task.id}
                      onClick={() => {
                        if (!isLockedOut) handleSelectRow(task);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                        isLockedOut
                          ? "cursor-not-allowed border-white/5 bg-black/20 opacity-55"
                          : isActive || isSelected
                            ? "cursor-pointer border-accent/45 bg-accent/10"
                            : "cursor-pointer border-white/6 bg-black/25 hover:border-white/15 hover:bg-white/4"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`grid size-4.5 shrink-0 place-items-center rounded-full border ${
                            isActive || isSelected
                              ? "border-accent bg-accent/20"
                              : status === "overdue"
                                ? "border-amber-400/50"
                                : "border-white/20"
                          }`}
                        >
                          {(isActive || isSelected) && (
                            <span className="size-2 rounded-full bg-accent" />
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="truncate text-[0.8125rem] font-semibold text-zinc-100">
                            {task.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] text-zinc-400">
                            <span>{task.focusMinutes ?? 25} min</span>
                            <span>·</span>
                            <span>
                              {task.date || "Today"}
                              {task.startTime ? ` ${task.startTime}` : ""}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[0.625rem] font-semibold ${STATUS_BADGE_CLASS[status]}`}
                        >
                          {STATUS_LABEL[status]}
                        </span>

                        {isActive ? (
                          <span className="rounded-full border border-accent/40 bg-accent/20 px-3 py-1 text-[0.6875rem] font-semibold text-accent">
                            Active
                          </span>
                        ) : isSelected ? (
                          <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[0.6875rem] font-semibold text-zinc-200">
                            Selected
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isLockedOut}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isLockedOut) return;
                              onTaskAction?.(task.id);
                            }}
                            className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.6875rem] font-semibold text-zinc-300 transition-colors hover:border-accent/45 hover:bg-accent/15 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Start
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Focus Activity */}
          <section className="rounded-2xl border border-white/8 bg-[#121616]/90 p-5 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-[0.9375rem] font-bold text-zinc-100">
                  Focus activity
                </h2>
                <p className="mt-0.5 text-[0.75rem] text-zinc-400">
                  <strong className="font-semibold text-accent">
                    {totalFocusLabel}
                  </strong>{" "}
                  focused {(data.focus.rangeLabel || "this week").toLowerCase()}
                </p>
              </div>

              {/* 7-day capsule bar chart */}
              <div className="flex items-end gap-2.5">
                {data.focus.series.map((bar) => {
                  const pct =
                    bar.value > 0
                      ? Math.max(
                          14,
                          Math.round((bar.value / maxSeriesVal) * 100),
                        )
                      : 8;
                  const isPeak = bar.day === peakDay && bar.value > 0;
                  return (
                    <div
                      key={bar.day}
                      title={`${bar.day}: ${Math.round(bar.value * 60)}m`}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div className="flex h-11 w-2.5 items-end rounded-full bg-white/5 p-0.5">
                        <div
                          className={`w-full rounded-full transition-all duration-300 ${
                            isPeak
                              ? "bg-accent shadow-[0_0_10px_rgba(45,212,191,0.55)]"
                              : "bg-white/25"
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[0.625rem] ${
                          isPeak
                            ? "font-semibold text-zinc-100"
                            : "text-zinc-500"
                        }`}
                      >
                        {bar.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-white/6 pt-3 text-[0.75rem]">
              <span className="flex items-center gap-1.5 text-zinc-400">
                <span className="text-accent">🛡</span>
                Gaze check · 5s pause · Brown noise
              </span>
              <button
                type="button"
                onClick={() => onNavigate?.("settings")}
                className="cursor-pointer font-semibold text-accent transition-colors hover:text-accent/80"
              >
                Settings →
              </button>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

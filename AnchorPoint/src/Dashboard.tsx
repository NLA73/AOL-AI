import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AppShell,
  Dot,
  GlassCard,
  ROUND_BTN,
  SMOOTH_TRANSITION,
  type NavKey,
} from "./Shell";
import {
  resolveCoverImage,
  type TodoFilterCategory,
  type TodoTaskItem,
} from "./TodoList";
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
  timerRemainingSeconds?: number;
  activeSessionTask?: TodoTaskItem | null;
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSignOut?: () => void;
  onStartFocus?: (taskId?: string | null) => void;
  onResetTimer?: () => void;
  onTaskAction?: (taskId: string) => void;
  /** Dipanggil saat angka Completed / Remaining ditekan → buka To-Do List di tab tertentu */
  onOpenTodo?: (filter: TodoFilterCategory) => void;
}

const fmtTime = (s: number) => {
  const safe = Math.max(0, Math.floor(s));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
};

const fmtNum = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });

function parseHhMmToMinutes(hhmm: string): number {
  const parts = hhmm.split(":");
  if (parts.length < 2) return -1;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (
    Number.isNaN(h) ||
    Number.isNaN(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return -1;
  }
  return h * 60 + m;
}

function formatMinutesToHhMm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[i + 2] ?? p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

export function buildFocusSeriesFromTasks(
  todoTasks: TodoTaskItem[],
  fallbackSeries: { day: string; value: number }[],
): { day: string; value: number }[] {
  if (!todoTasks.length) return fallbackSeries;

  const dayMap = new Map<string, number>();
  for (const t of todoTasks) {
    const label = t.date.slice(5); // MM-DD
    const prev = dayMap.get(label) ?? 0;
    dayMap.set(label, prev + (Number(t.focusMinutes) || 0) / 60);
  }

  return Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, minutesAsHours]) => ({
      day,
      value: Number(minutesAsHours.toFixed(2)),
    }));
}

const REMAINING_LABEL: Record<TodoFilterCategory, string> = {
  today: "Today",
  upcoming: "Upcoming",
  overdue: "Overdue",
  done: "Done",
};

const PILL: Record<TagVariant | "plain", string> = {
  deep: "bg-accent/18 text-accent border border-accent/25",
  reading: "bg-white/8 text-zinc-300 border border-white/8",
  quick: "bg-white/8 text-zinc-300 border border-white/8",
  overdue: "bg-amber-400/15 text-amber-300 border border-amber-400/30",
  plain: "bg-accent/18 text-accent border border-accent/25",
};

function Pill({
  variant = "plain",
  children,
}: {
  variant?: TagVariant | "plain";
  children: ReactNode;
}) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[0.5625rem] ${SMOOTH_TRANSITION} ${PILL[variant]}`}
    >
      {children}
    </span>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center justify-between gap-2">{children}</div>
);

function FocusChart({
  series,
  peakLabel,
}: {
  series: DashboardData["focus"]["series"];
  peakLabel?: string;
}) {
  const W = 220,
    H = 100,
    PX = 6,
    PY = 18;
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { pts, peakIdx, path } = useMemo(() => {
    const max = Math.max(...series.map((s) => s.value), 0.0001);
    const pts: [number, number][] = series.map((s, i) => [
      series.length === 1
        ? W / 2
        : PX + (i * (W - PX * 2)) / (series.length - 1),
      H - 8 - (s.value / max) * (H - 8 - PY),
    ]);
    const peakIdx = series.reduce(
      (b, s, i) => (s.value > series[b].value ? i : b),
      0,
    );
    return { pts, peakIdx, path: smoothPath(pts) };
  }, [series]);

  // Kosong / semua 0 → tampilkan keadaan kosong, bukan grafik palsu
  if (!series.length || !series.some((s) => s.value > 0))
    return (
      <div className="grid min-h-40 flex-1 place-items-center rounded-xl border border-dashed border-white/10 bg-black/20 px-4 text-center">
        <div>
          <p className="text-[0.6562rem] font-semibold text-zinc-200">
            No focus data yet
          </p>
          <p className="mt-1 text-[0.5312rem] text-muted">
            Start a focus session to see your chart here.
          </p>
        </div>
      </div>
    );

  const activeIdx = hoveredIdx ?? peakIdx;
  const activePoint = series[activeIdx];
  const isDefaultPeak = hoveredIdx === null;
  const badgeText =
    isDefaultPeak && peakLabel
      ? peakLabel
      : `${fmtNum(activePoint.value)}h · ${activePoint.day}${activeIdx === peakIdx ? " (peak)" : ""}`;

  const [ax, ay] = pts[activeIdx];
  // Dengan 1 titik, path kosong → jangan digambar (ini yang bikin error <path> d)
  const area = path
    ? `${path} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z`
    : "";

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      <div className="relative min-h-40 flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          role="img"
          aria-label="Focus activity chart"
        >
          <defs>
            <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2dd4bf" stopOpacity=".35" />
              <stop offset="1" stopColor="#2dd4bf" stopOpacity="0" />
            </linearGradient>
          </defs>
          {path && (
            <>
              <path d={area} fill="url(#fill)" />
              <path
                d={path}
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>

        {pts.map(([x, y], i) => {
          const isHighlighted = i === activeIdx;
          const isPeak = i === peakIdx;
          return (
            <button
              key={series[i].day}
              type="button"
              onMouseEnter={() => setHoveredIdx(i)}
              onFocus={() => setHoveredIdx(i)}
              aria-label={`${series[i].day}: ${fmtNum(series[i].value)} hours`}
              className="group absolute -translate-1/2 cursor-pointer rounded-full p-2 focus-visible:outline-none"
              style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
            >
              <i
                className={`block rounded-full ${SMOOTH_TRANSITION} ${
                  isHighlighted
                    ? "size-2.5 scale-110 bg-teal-50 ring-3 ring-accent/35"
                    : isPeak
                      ? "size-2 bg-teal-50/90 group-hover:scale-125"
                      : "size-1.5 bg-accent group-hover:scale-150 group-hover:bg-teal-100"
                }`}
              />
            </button>
          );
        })}

        <span
          className={`pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[0.5312rem] ${SMOOTH_TRANSITION} ${
            isDefaultPeak
              ? "border-accent/50 bg-accent/20 text-teal-100"
              : "border-accent/70 bg-[#0c1a1c]/95 text-accent shadow-[0_6px_18px_rgba(0,0,0,.45)]"
          }`}
          style={{
            left: `${Math.min(Math.max((ax / W) * 100, 22), 78)}%`,
            top: `calc(${(ay / H) * 100}% - 1.65rem)`,
          }}
        >
          {badgeText}
        </span>
      </div>

      <div className="mt-2 flex justify-between text-[0.5312rem] text-muted">
        {series.map((s, i) => (
          <button
            key={s.day}
            type="button"
            onMouseEnter={() => setHoveredIdx(i)}
            onClick={() => setHoveredIdx(i === hoveredIdx ? null : i)}
            className={`cursor-pointer rounded px-0.5 ${SMOOTH_TRANSITION} ${
              i === activeIdx
                ? "font-semibold text-accent"
                : "text-muted hover:text-zinc-200"
            }`}
          >
            {s.day}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard({
  data,
  todoTasks,
  peakHours,
  activeNav = "home",
  menuOpen,
  timerRunning,
  timerLocked,
  timerRemainingSeconds,
  activeSessionTask,
  onMenuToggle,
  onNavigate,
  onSignOut,
  onStartFocus,
  onResetTimer,
  onTaskAction,
  onOpenTodo,
}: DashboardProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const clockId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(clockId);
  }, []);

  const currentDateIso = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [now]);

  const currentTimeHhMm = useMemo(() => {
    const h = String(now.getHours()).padStart(2, "0");
    const m = String(now.getMinutes()).padStart(2, "0");
    return `${h}:${m}`;
  }, [now]);

  const currentTaskAtNow = useMemo(() => {
    if (!todoTasks?.length) return null;
    const nowMin = parseHhMmToMinutes(currentTimeHhMm);
    if (nowMin < 0) return null;

    return (
      todoTasks.find((task) => {
        if (task.done) return false;
        if (task.date !== currentDateIso) return false;
        const startMin = parseHhMmToMinutes(task.startTime);
        if (startMin < 0) return false;
        const focusMin = Math.max(1, Number(task.focusMinutes) || 25);
        const endMin = startMin + focusMin;
        return nowMin >= startMin && nowMin < endMin;
      }) ?? null
    );
  }, [todoTasks, currentDateIso, currentTimeHhMm]);

  const [isRunning, setIsRunning] = useState(false);
  const activeSessionRunning = Boolean(timerRunning ?? isRunning);
  const isSessionActiveOrLocked = Boolean(activeSessionRunning || timerLocked);

  const displayedTask = useMemo(() => {
    if (isSessionActiveOrLocked && activeSessionTask) {
      return activeSessionTask;
    }
    return currentTaskAtNow;
  }, [isSessionActiveOrLocked, activeSessionTask, currentTaskAtNow]);

  const sessionInitialSeconds = useMemo(() => {
    if (!todoTasks) return data.session.remainingSeconds;
    return displayedTask
      ? Math.max(1, Number(displayedTask.focusMinutes) || 25) * 60
      : 0;
  }, [todoTasks, displayedTask, data.session.remainingSeconds]);

  const sessionTagLabel = useMemo(() => {
    if (!todoTasks) return data.session.tag;
    return displayedTask ? data.session.tag : "No Task";
  }, [todoTasks, displayedTask, data.session.tag]);

  const sessionWindowLabel = useMemo(() => {
    if (!todoTasks) return data.session.window;
    if (!displayedTask) return `${currentTimeHhMm} · No task`;
    const startMin = parseHhMmToMinutes(displayedTask.startTime);
    const focusMin = Math.max(1, Number(displayedTask.focusMinutes) || 25);
    const endLabel =
      startMin >= 0
        ? formatMinutesToHhMm(startMin + focusMin)
        : displayedTask.endTime;
    return `${displayedTask.startTime} – ${endLabel}`;
  }, [todoTasks, displayedTask, currentTimeHhMm, data.session.window]);

  const sessionTitleLabel = useMemo(() => {
    if (!todoTasks) return data.session.title;
    return displayedTask ? displayedTask.title : "No task scheduled right now";
  }, [todoTasks, displayedTask, data.session.title]);

  const [secondsLeft, setSecondsLeft] = useState(sessionInitialSeconds);

  useEffect(() => {
    if (isSessionActiveOrLocked) return;
    setSecondsLeft(sessionInitialSeconds);
    setIsRunning(false);
  }, [sessionInitialSeconds, isSessionActiveOrLocked]);

  useEffect(() => {
    if (typeof timerRemainingSeconds === "number" && isSessionActiveOrLocked) {
      setSecondsLeft(timerRemainingSeconds);
    }
  }, [timerRemainingSeconds, isSessionActiveOrLocked]);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const displayedSeconds =
    typeof timerRemainingSeconds === "number" && isSessionActiveOrLocked
      ? timerRemainingSeconds
      : secondsLeft;

  const computedStats = useMemo(() => {
    // Hanya pakai angka bawaan kalau daftar task memang tidak dikirim sama sekali
    if (!todoTasks) {
      return {
        pct: Math.min(100, Math.max(0, data.taskProgress.percent)),
        inProgressCount: data.stats.inProgress,
        completedCount: data.stats.completed,
        remainingCount: data.stats.inProgress + data.stats.upNext,
        remainingTarget: "today" as TodoFilterCategory,
        totalHours: data.focus.totalHours,
        series: data.focus.series,
      };
    }

    const open = todoTasks.filter((t) => !t.done);
    const completedCount = todoTasks.length - open.length;
    const todayCount = open.filter((t) => t.date === currentDateIso).length;
    const upcomingCount = open.filter((t) => t.date > currentDateIso).length;
    const overdueCount = open.length - todayCount - upcomingCount;

    // Remaining → buka tab yang isinya memang ada
    const remainingTarget: TodoFilterCategory =
      todayCount > 0
        ? "today"
        : upcomingCount > 0
          ? "upcoming"
          : overdueCount > 0
            ? "overdue"
            : "today";

    return {
      pct: todoTasks.length
        ? Math.round((completedCount / todoTasks.length) * 100)
        : 0,
      inProgressCount: isSessionActiveOrLocked ? 1 : 0,
      completedCount,
      remainingCount: open.length,
      remainingTarget,
      totalHours: data.focus.totalHours,
      series: data.focus.series,
    };
  }, [todoTasks, data, currentDateIso, isSessionActiveOrLocked]);

  const [queueRange, setQueueRange] = useState<InsightRange>("week");
  // Peak focus hour pada rentang terpilih (dari Insights)
  const peakHour = [...(peakHours?.[queueRange] ?? [])].sort(
    (a, b) => b.minutes - a.minutes,
  )[0]?.hour;

  // Antrian task: dari task sungguhan (hari ini → mendatang → terlewat), maksimal 3
  const queueTasks = useMemo<DashboardData["tasks"]>(() => {
    if (!todoTasks) return data.tasks;
    const nowMs = new Date(`${currentDateIso}T${currentTimeHhMm}`).getTime();
    const distance = (t: TodoTaskItem) =>
      Math.abs(new Date(`${t.date}T${t.startTime}`).getTime() - nowMs);
    const maxDays = queueRange === "day" ? 0 : queueRange === "week" ? 7 : 30;
    const limit =
      new Date(`${currentDateIso}T23:59`).getTime() + maxDays * 86_400_000;

    return todoTasks
      .filter(
        (t) =>
          !t.done && new Date(`${t.date}T${t.startTime}`).getTime() <= limit,
      )
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, 3)
      .map((t, index) => {
        const overdue = t.date < currentDateIso;
        const mins = Number(t.focusMinutes) || 25;
        const isCurrent = t.id === displayedTask?.id;
        return {
          id: t.id,
          time:
            t.date === currentDateIso
              ? t.startTime
              : `${t.date.slice(5)} · ${t.startTime}`,
          title:
            peakHour && t.startTime.slice(0, 2) === peakHour.slice(0, 2)
              ? `${t.title} ⚡`
              : t.title,
          tag: overdue
            ? "Overdue"
            : mins >= 30
              ? "Deep"
              : mins >= 16
                ? "Focus"
                : "Quick",
          variant: (overdue
            ? "overdue"
            : mins >= 30
              ? "deep"
              : mins >= 16
                ? "reading"
                : "quick") as TagVariant,
          action: isCurrent && activeSessionRunning ? "In Progress" : "Start",
          active:
            displayedTask && activeSessionRunning ? isCurrent : index === 0,
          cover: resolveCoverImage(t.coverImage),
          description: t.description,
        };
      });
  }, [
    todoTasks,
    data.tasks,
    currentDateIso,
    displayedTask,
    activeSessionRunning,
    currentTimeHhMm,
    queueRange,
    peakHour,
  ]);

  const openTodo = (filter: TodoFilterCategory) =>
    onOpenTodo ? onOpenTodo(filter) : onNavigate?.("todo");

  const hasNoTaskNow = Boolean(
    todoTasks && !displayedTask && !isSessionActiveOrLocked,
  );

  return (
    <AppShell
      title="Dashboard"
      user={data.user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onSignOut={onSignOut}
      onDeviceNote={data.onDeviceNote}
    >
      <main className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr_1.08fr] lg:grid-rows-[auto_1fr]">
        <GlassCard
          className={`flex flex-col hover:border-white/14 ${SMOOTH_TRANSITION}`}
        >
          <small className="text-[0.5938rem] text-muted">Task progress</small>
          <div className="mb-2.5 mt-1.5 flex items-end gap-2 text-[1.75rem] font-semibold leading-none">
            {computedStats.pct}%
            <span className="text-[0.5938rem] font-normal leading-tight text-muted">
              {data.taskProgress.caption}
            </span>
          </div>
          <div
            className="mb-3.5 h-1 overflow-hidden rounded-full bg-white/8"
            role="progressbar"
            aria-valuenow={computedStats.pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i
              className="block h-full rounded-full bg-accent shadow-[0_0_10px_var(--color-accent)] transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${computedStats.pct}%` }}
            />
          </div>
          <div className="mt-auto grid grid-cols-3 divide-x divide-white/8 rounded-xl bg-black/30 px-1.5 py-2.5 text-center">
            {[
              {
                n: computedStats.inProgressCount,
                l: "In Progress",
                c: "",
                hint: "Open Focus Timer",
                go: () => onNavigate?.("timer"),
              },
              {
                n: computedStats.completedCount,
                l: "Completed",
                c: "text-accent",
                hint: "View Done tasks",
                go: () => openTodo("done"),
              },
              {
                n: computedStats.remainingCount,
                l: "Remaining",
                c: "",
                hint: `View ${REMAINING_LABEL[computedStats.remainingTarget]} tasks`,
                go: () => openTodo(computedStats.remainingTarget),
              },
            ].map((s) => (
              <button
                key={s.l}
                type="button"
                onClick={s.go}
                title={s.hint}
                aria-label={`${s.n} ${s.l}. ${s.hint}`}
                className={`group cursor-pointer rounded-lg py-0.5 hover:bg-accent/10 active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${SMOOTH_TRANSITION}`}
              >
                <b className={`block text-[0.9375rem] ${s.c}`}>{s.n}</b>
                <small className="text-[0.5312rem] text-muted group-hover:text-accent">
                  {s.l}
                </small>
              </button>
            ))}
          </div>
        </GlassCard>

        <GlassCard
          className={`flex flex-col hover:border-white/14 ${SMOOTH_TRANSITION}`}
        >
          <Row>
            <Pill>{sessionTagLabel}</Pill>
            <small className="text-[0.5938rem] text-muted">
              {sessionWindowLabel}
            </small>
          </Row>
          <h2 className="my-3 text-[0.8125rem] font-semibold">
            {sessionTitleLabel}
          </h2>
          <div className="mb-2.5 flex items-end justify-between rounded-xl border border-white/6 bg-black/30 px-3 py-2.5">
            <div>
              <div className="flex items-center gap-1.5">
                <Dot on={activeSessionRunning} />
                <small className="text-[0.5938rem] text-muted">
                  {activeSessionRunning
                    ? "Focus Timer · Running"
                    : "Focus Timer"}
                </small>
              </div>
              <strong className="mt-0.5 block text-[1.375rem] font-semibold tabular-nums">
                {fmtTime(displayedSeconds)}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={hasNoTaskNow}
                onClick={() => {
                  setIsRunning(false);
                  setSecondsLeft(sessionInitialSeconds);
                  onResetTimer?.();
                }}
                aria-label="Reset timer"
                title="Reset timer"
                className={`${ROUND_BTN} size-6 text-[0.6875rem] hover:scale-105 hover:border-accent/45 hover:text-accent active:scale-95 hover:-rotate-150 disabled:cursor-not-allowed disabled:opacity-40`}
              >
                ↻
              </button>
            </div>
          </div>
          <button
            type="button"
            disabled={hasNoTaskNow}
            onClick={() => {
              if (activeSessionRunning) {
                onNavigate?.("timer");
                return;
              }
              setIsRunning(true);
              onStartFocus?.(displayedTask?.id ?? null);
              onNavigate?.("timer");
            }}
            className={`mt-auto w-full rounded-full border py-2 text-[0.625rem] font-semibold active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border-white/8 disabled:bg-white/[0.03] disabled:text-zinc-500 ${SMOOTH_TRANSITION} ${
              activeSessionRunning
                ? "border-accent/60 bg-accent/22 text-accent shadow-[0_0_18px_rgba(45,212,191,.22)] hover:bg-accent/30 hover:-translate-y-0.5"
                : "border-white/10 bg-white/7 text-zinc-100 hover:-translate-y-0.5 hover:border-accent/45 hover:bg-accent/18 hover:text-accent hover:shadow-[0_6px_18px_rgba(45,212,191,.16)]"
            }`}
          >
            {hasNoTaskNow
              ? "No task scheduled right now"
              : activeSessionRunning
                ? "In Progress"
                : "▶ Start Focus Session"}
          </button>
        </GlassCard>

        <div className="grid gap-3 lg:row-span-2 lg:grid-rows-[1fr_auto]">
          <GlassCard
            className={`flex flex-col hover:border-white/14 ${SMOOTH_TRANSITION}`}
          >
            <Row>
              <small className="text-[0.5938rem] text-muted">
                Focus activity
              </small>
              <span className="rounded-lg border border-white/6 bg-white/7 px-2 py-0.5 text-[0.5625rem] text-zinc-300">
                ▢ {data.focus.rangeLabel}
              </span>
            </Row>
            <div className="mb-2.5 mt-1.5 flex items-end gap-2 text-[1.75rem] font-semibold leading-none">
              {fmtNum(computedStats.totalHours)}
              <span className="text-[0.5938rem] font-normal leading-tight text-muted">
                hours
                <br />
                focused
              </span>
            </div>
            <FocusChart
              series={computedStats.series}
              peakLabel={data.focus.peakLabel}
            />
          </GlassCard>

          <GlassCard className={`hover:border-white/14 ${SMOOTH_TRANSITION}`}>
            <Row>
              <b className="text-[0.6875rem] font-semibold">System reminders</b>
              <small className="text-[0.5938rem] text-muted">
                {data.reminderSource}
              </small>
            </Row>
            <ul className="mt-2.5 grid list-none gap-2 p-0">
              {data.reminders.map((r) => (
                <li
                  key={r.id}
                  className={`flex items-center gap-2 rounded-lg px-1.5 py-0.5 text-[0.625rem] hover:bg-white/[0.03] ${SMOOTH_TRANSITION}`}
                >
                  <Dot on={r.state === "active"} />
                  <span className="flex-1">{r.label}</span>
                  <small
                    className={`text-[0.5938rem] ${
                      r.state === "active" ? "text-accent" : "text-muted"
                    }`}
                  >
                    {r.value}
                  </small>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>

        <GlassCard
          className={`flex flex-col hover:border-white/14 lg:col-span-2 ${SMOOTH_TRANSITION}`}
        >
          <Row>
            <b className="text-[0.6875rem] font-semibold">Smart Task Queue</b>
            <div className="ml-auto mr-2 flex items-center gap-1">
              {peakHour && (
                <small className="mr-1 text-[0.5625rem] text-accent">
                  ⚡ Peak focus hour {peakHour}
                </small>
              )}
              {(["day", "week", "month"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={queueRange === r}
                  onClick={() => setQueueRange(r)}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[0.5625rem] capitalize ${
                    queueRange === r
                      ? "bg-accent/20 text-accent"
                      : "text-muted hover:text-accent"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openTodo(computedStats.remainingTarget)}
              className={`cursor-pointer rounded-full px-2 py-0.5 text-[0.5625rem] text-muted hover:text-accent focus-visible:outline-2 focus-visible:outline-accent ${SMOOTH_TRANSITION}`}
            >
              View all →
            </button>
          </Row>

          <div className="mt-3 grid flex-1 grid-cols-1 gap-2.5 md:grid-cols-3">
            {queueTasks.length === 0 && (
              <div className="col-span-full grid place-items-center gap-2 rounded-xl border border-dashed border-white/10 bg-black/20 py-8 text-center">
                <p className="text-[0.6562rem] font-semibold text-zinc-200">
                  No tasks yet
                </p>
                <p className="text-[0.5312rem] text-muted">
                  Add tasks in To-Do List to queue them here.
                </p>
                <button
                  type="button"
                  onClick={() => openTodo("today")}
                  className={`cursor-pointer rounded-full border border-accent/55 bg-accent/20 px-3 py-1 text-[0.5625rem] font-semibold text-accent hover:bg-accent/30 ${SMOOTH_TRANSITION}`}
                >
                  + Add Task
                </button>
              </div>
            )}
            {queueTasks.map((t) => (
              <article
                key={t.id}
                className={`group grid grid-rows-[1fr_auto_auto_auto] gap-2 rounded-xl border bg-black/25 p-2.5 hover:-translate-y-0.5 hover:bg-black/35 ${SMOOTH_TRANSITION} ${
                  t.active
                    ? "border-accent/50 shadow-[0_8px_22px_rgba(45,212,191,.1)]"
                    : "border-white/8 hover:border-accent/35"
                }`}
              >
                {t.cover && (
                  <div className="relative min-h-32 overflow-hidden rounded-lg">
                    <img
                      src={t.cover}
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                    />
                  </div>
                )}
                <small className="text-[0.5938rem] text-muted">{t.time}</small>
                <div>
                  <b className="text-[0.6875rem] font-semibold text-zinc-100">
                    {t.title}
                  </b>
                  {t.description && (
                    <p className="mt-1 line-clamp-3 break-words text-[0.5938rem] leading-relaxed text-muted">
                      {t.description}
                    </p>
                  )}
                </div>
                <Row>
                  <Pill variant={t.variant}>{t.tag}</Pill>
                  <button
                    type="button"
                    onClick={() => onTaskAction?.(t.id)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[0.5938rem] font-medium hover:scale-105 active:scale-95 ${SMOOTH_TRANSITION} ${
                      t.active
                        ? "bg-accent/18 text-accent hover:bg-accent/28"
                        : "bg-white/[0.04] text-zinc-300 hover:bg-accent/15 hover:text-accent"
                    }`}
                  >
                    {t.action}
                  </button>
                </Row>
              </article>
            ))}
          </div>
        </GlassCard>
      </main>
    </AppShell>
  );
}

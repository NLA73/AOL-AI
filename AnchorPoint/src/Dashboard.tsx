import { useMemo, useState, type ReactNode } from "react";

/* ───────────── Types: bentuk data dari backend ───────────── */

export type TagVariant = "deep" | "reading" | "quick";
export type NavKey = "home" | "todo" | "timer" | "insights" | "settings";

export interface DashboardData {
  user: { name: string; initial: string };
  taskProgress: { percent: number; caption: string }; // 0-100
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
  activeNav?: NavKey;
  menuOpen?: boolean;
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onStartFocus?: () => void;
  onResetTimer?: () => void;
  onAddTask?: (title: string) => void;
  onTaskAction?: (taskId: string) => void;
}

/* ───────────── Helpers ───────────── */

const fmtTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtNum = (n: number) =>
  n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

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

/* ───────────── Komponen kecil yang dipakai ulang ───────────── */

// Gaya "glass" ditulis SEKALI di sini, dipakai di semua kartu.
const GLASS =
  "bg-linear-to-br from-white/6 to-white/[0.015] border border-white/8 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,.35)]";

function GlassCard({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${GLASS} rounded-2xl p-3.5 ${className}`}>
      {children}
    </section>
  );
}

const PILL: Record<TagVariant | "plain", string> = {
  deep: "bg-accent/18 text-accent",
  reading: "bg-white/8 text-zinc-300",
  quick: "bg-white/8 text-zinc-300",
  plain: "bg-accent/18 text-accent",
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
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[0.5625rem] ${PILL[variant]}`}
    >
      {children}
    </span>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center justify-between gap-2">{children}</div>
);

const Dot = ({ on = true }: { on?: boolean }) => (
  <i
    className={`inline-block size-1.5 rounded-full ${on ? "bg-accent shadow-[0_0_8px_var(--color-accent)]" : "bg-zinc-500"}`}
  />
);

const ROUND_BTN =
  "grid place-items-center rounded-full border border-white/8 bg-white/5 text-zinc-100 hover:bg-accent/15 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent";

const Burger = () => (
  <svg
    viewBox="0 0 24 24"
    className="size-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden
  >
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

/* ───────────── Grafik ───────────── */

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
  const { pts, peakIdx, path } = useMemo(() => {
    const max = Math.max(...series.map((s) => s.value), 0.0001);
    const pts: [number, number][] = series.map((s, i) => [
      PX + (i * (W - PX * 2)) / Math.max(series.length - 1, 1),
      H - 8 - (s.value / max) * (H - 8 - PY),
    ]);
    const peakIdx = series.reduce(
      (b, s, i) => (s.value > series[b].value ? i : b),
      0,
    );
    return { pts, peakIdx, path: smoothPath(pts) };
  }, [series]);

  if (!series.length)
    return <p className="py-6 text-center text-muted">Belum ada data fokus</p>;

  const peak = series[peakIdx];
  const label = peakLabel ?? `${fmtNum(peak.value)}h peak · ${peak.day}`;
  const [px, py] = pts[peakIdx];
  const area = `${path} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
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
          <path d={area} fill="url(#fill)" />
          <path
            d={path}
            fill="none"
            stroke="#2dd4bf"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Titik data: posisi dari data → pakai style */}
        {pts.map(([x, y], i) => (
          <i
            key={i}
            className={`absolute -translate-1/2 rounded-full ${i === peakIdx ? "size-2 bg-teal-50" : "size-1.5 bg-accent"}`}
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
          />
        ))}

        <span
          className="absolute -translate-x-1/2 whitespace-nowrap rounded-full border border-accent/50 bg-accent/20 px-1.5 py-0.5 text-[0.5312rem] text-teal-100"
          style={{
            left: `${Math.min(Math.max((px / W) * 100, 22), 78)}%`,
            top: `calc(${(py / H) * 100}% - 1.6rem)`,
          }}
        >
          {label}
        </span>
      </div>

      <div className="mt-2 flex justify-between text-[0.5312rem] text-muted">
        {series.map((s, i) => (
          <span key={s.day} className={i === peakIdx ? "text-zinc-100" : ""}>
            {s.day}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ───────────── Halaman ───────────── */

const NAV: { key: NavKey; label: string; icon: string }[] = [
  { key: "home", label: "Home", icon: "⌂" },
  { key: "todo", label: "To-Do List", icon: "☰" },
  { key: "timer", label: "Focus Timer", icon: "◔" },
  { key: "insights", label: "Insights", icon: "▥" },
  { key: "settings", label: "Settings", icon: "⚙" },
];

export default function Dashboard({
  data,
  activeNav = "home",
  menuOpen,
  onMenuToggle,
  onNavigate,
  onStartFocus,
  onResetTimer,
  onAddTask,
  onTaskAction,
}: DashboardProps) {
  const [innerOpen, setInnerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const open = menuOpen ?? innerOpen;
  const toggle = () =>
    onMenuToggle ? onMenuToggle(!open) : setInnerOpen(!open);
  const pct = Math.min(100, Math.max(0, data.taskProgress.percent));

  const submit = () => {
    const t = draft.trim();
    if (!t) return;
    onAddTask?.(t);
    setDraft("");
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-bg bg-[radial-gradient(900px_400px_at_50%_-10%,rgba(45,212,191,.10),transparent_60%)] p-3.5 font-sans text-xs text-zinc-100">
      <div className="flex flex-1 items-stretch gap-3">
        {/* Sidebar: kolom sendiri, konten bergeser ke kanan saat terbuka */}
        {open && (
          <aside
            aria-label="Menu"
            className={`${GLASS} flex w-40 shrink-0 flex-col gap-4 rounded-2xl bg-linear-to-b from-accent/15 to-bg/85 p-3`}
          >
            <div className="flex items-center gap-2 text-[0.5625rem] tracking-wider text-zinc-300">
              <button
                onClick={toggle}
                aria-label="Tutup menu"
                className={`${ROUND_BTN} size-8`}
              >
                <Burger />
              </button>
              MENU
            </div>
            <nav className="grid gap-1">
              {NAV.map((n) => (
                <button
                  key={n.key}
                  onClick={() => onNavigate?.(n.key)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-[0.625rem] ${
                    n.key === activeNav
                      ? "border-accent/40 bg-accent/15 text-zinc-100"
                      : "border-transparent text-zinc-300 hover:bg-white/5"
                  }`}
                >
                  <em className="w-3 not-italic text-muted">{n.icon}</em>
                  {n.label}
                </button>
              ))}
            </nav>
            {data.onDeviceNote && (
              <div className="mt-auto flex items-center gap-2 rounded-xl bg-black/30 p-2 text-[0.5625rem]">
                <Dot />
                <div>
                  <b className="block">{data.onDeviceNote.title}</b>
                  <small className="text-[0.5312rem] text-muted">
                    {data.onDeviceNote.subtitle}
                  </small>
                </div>
              </div>
            )}
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header: hamburger bulat di LUAR pill (hilang saat menu terbuka) */}
          <div className="flex items-center gap-3">
            {!open && (
              <button
                onClick={toggle}
                aria-label="Buka menu"
                aria-expanded={open}
                className={`${ROUND_BTN} size-10 shrink-0`}
              >
                <Burger />
              </button>
            )}
            <header
              className={`${GLASS} flex flex-1 items-center gap-2.5 rounded-full bg-linear-to-r from-accent/12 via-white/2 to-white/2 px-4 py-2.5`}
            >
              <h1 className="flex flex-1 items-center gap-2 text-[0.8125rem] font-semibold">
                <Dot /> Dashboard
              </h1>
              <span className="flex items-center gap-1.5 rounded-full bg-white/6 py-0.5 pl-0.5 pr-2.5 text-[0.625rem]">
                <b className="grid size-4.5 place-items-center rounded-full bg-yellow-300 text-[0.5625rem] text-zinc-900">
                  {data.user.initial}
                </b>
                {data.user.name}
              </span>
            </header>
          </div>

          <main className="mt-3 grid flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr_1.08fr] lg:grid-rows-[auto_1fr]">
            {/* Task progress */}
            <GlassCard className="flex flex-col">
              <small className="text-[0.5938rem] text-muted">
                Task progress
              </small>
              <div className="mb-2.5 mt-1.5 flex items-end gap-2 text-[1.75rem] font-semibold leading-none">
                {pct}%
                <span className="text-[0.5938rem] font-normal leading-tight text-muted">
                  {data.taskProgress.caption}
                </span>
              </div>
              <div
                className="mb-3.5 h-1 overflow-hidden rounded-full bg-white/8"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {/* Lebar dinamis → style */}
                <i
                  className="block h-full rounded-full bg-accent shadow-[0_0_10px_var(--color-accent)] transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-auto grid grid-cols-3 divide-x divide-white/8 rounded-xl bg-black/30 px-1.5 py-2.5 text-center">
                {[
                  { n: data.stats.inProgress, l: "In Progress", c: "" },
                  { n: data.stats.completed, l: "Completed", c: "text-accent" },
                  { n: data.stats.upNext, l: "Up Next", c: "" },
                ].map((s) => (
                  <div key={s.l}>
                    <b className={`block text-[0.9375rem] ${s.c}`}>{s.n}</b>
                    <small className="text-[0.5312rem] text-muted">{s.l}</small>
                  </div>
                ))}
              </div>
            </GlassCard>

            {/* Session */}
            <GlassCard className="flex flex-col">
              <Row>
                <Pill>{data.session.tag}</Pill>
                <small className="text-[0.5938rem] text-muted">
                  {data.session.window}
                </small>
              </Row>
              <h2 className="my-3 text-[0.8125rem] font-semibold">
                {data.session.title}
              </h2>
              <div className="mb-2.5 flex items-end justify-between rounded-xl bg-black/30 px-3 py-2.5">
                <div>
                  <small className="text-[0.5938rem] text-muted">
                    Focus Timer
                  </small>
                  <strong className="mt-0.5 block text-[1.375rem] font-semibold">
                    {fmtTime(data.session.remainingSeconds)}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <small className="text-[0.5938rem] text-muted">
                    {data.session.percentLeft}%
                  </small>
                  <button
                    onClick={onResetTimer}
                    aria-label="Reset timer"
                    className={`${ROUND_BTN} size-5 text-[0.6875rem]`}
                  >
                    ↻
                  </button>
                </div>
              </div>
              <button
                onClick={onStartFocus}
                className="mt-auto w-full cursor-pointer rounded-full border border-white/8 bg-white/7 py-2 text-[0.625rem] font-semibold hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
              >
                ▶ Start Focus Session
              </button>
            </GlassCard>

            {/* Kolom kanan: menumpuk 2 baris di layar besar */}
            <div className="grid gap-3 lg:row-span-2 lg:grid-rows-[1fr_auto]">
              <GlassCard className="flex flex-col">
                <Row>
                  <small className="text-[0.5938rem] text-muted">
                    Focus activity
                  </small>
                  <span className="rounded-lg bg-white/7 px-2 py-0.5 text-[0.5625rem] text-zinc-300">
                    ▢ {data.focus.rangeLabel}
                  </span>
                </Row>
                <div className="mb-2.5 mt-1.5 flex items-end gap-2 text-[1.75rem] font-semibold leading-none">
                  {fmtNum(data.focus.totalHours)}
                  <span className="text-[0.5938rem] font-normal leading-tight text-muted">
                    hours
                    <br />
                    focused
                  </span>
                </div>
                <FocusChart
                  series={data.focus.series}
                  peakLabel={data.focus.peakLabel}
                />
              </GlassCard>

              <GlassCard>
                <Row>
                  <b className="text-[0.6875rem] font-semibold">
                    System reminders
                  </b>
                  <small className="text-[0.5938rem] text-muted">
                    {data.reminderSource}
                  </small>
                </Row>
                <ul className="mt-2.5 grid list-none gap-2 p-0">
                  {data.reminders.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center gap-2 text-[0.625rem]"
                    >
                      <Dot on={r.state === "active"} />
                      <span className="flex-1">{r.label}</span>
                      <small
                        className={`text-[0.5938rem] ${r.state === "active" ? "text-accent" : "text-muted"}`}
                      >
                        {r.value}
                      </small>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            </div>

            {/* Smart queue: lebar 2 kolom */}
            <GlassCard className="flex flex-col lg:col-span-2">
              <Row>
                <b className="text-[0.6875rem] font-semibold">
                  Smart Task Queue
                </b>
                <div className="flex gap-1.5">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submit()}
                    placeholder="Add a quick task…"
                    aria-label="Add a quick task"
                    className="w-37 rounded-full border border-white/8 bg-black/30 px-3 py-1.5 text-[0.625rem] placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
                  />
                  <button
                    onClick={submit}
                    className="cursor-pointer rounded-full border border-white/8 bg-white/7 px-3 py-1.5 text-[0.625rem] font-semibold hover:bg-accent/15"
                  >
                    + Add
                  </button>
                </div>
              </Row>
              <div className="mt-3 grid flex-1 grid-cols-1 gap-2.5 md:grid-cols-3">
                {data.tasks.map((t) => (
                  <article
                    key={t.id}
                    className={`grid grid-rows-[auto_1fr_auto] gap-3 rounded-xl border bg-black/25 p-2.5 ${t.active ? "border-accent/45" : "border-white/8"}`}
                  >
                    <Row>
                      <small className="text-[0.5938rem] text-muted">
                        {t.time}
                      </small>
                      <i className="size-3 rounded-full border border-white/25" />
                    </Row>
                    <b className="text-[0.6875rem] font-semibold">{t.title}</b>
                    <Row>
                      <Pill variant={t.variant}>{t.tag}</Pill>
                      <button
                        onClick={() => onTaskAction?.(t.id)}
                        className={`cursor-pointer text-[0.5938rem] ${t.active ? "text-accent" : "text-muted"}`}
                      >
                        {t.action}
                      </button>
                    </Row>
                  </article>
                ))}
              </div>
            </GlassCard>
          </main>
        </div>
      </div>
    </div>
  );
}

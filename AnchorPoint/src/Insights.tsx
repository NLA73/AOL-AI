import { useEffect, useMemo, useState } from "react";
import { AppShell, Dot, type NavKey } from "./Shell";
export type { NavKey };

export type InsightRange = "day" | "week" | "month";
export type DistractionCategory = "gaze" | "site" | "posture" | "fatigue";

export interface FocusHourPoint {
  hour: string;
  minutes: number;
}

export interface DistractionItem {
  id: string;
  label: string;
  count: number;
  category: DistractionCategory;
  percent?: number;
}

export interface AiSuggestionItem {
  id: string;
  title: string;
  description: string;
  highlighted?: boolean;
}

export interface InsightsData {
  range: InsightRange;
  seriesByRange: Record<InsightRange, FocusHourPoint[]>;
  peakBadgeText?: string;
  summaryHighlight?: string;
  summaryNote?: string;
  totalDrifts: number;
  driftWindowLabel: string;
  distractions: DistractionItem[];
  distractionFootnote?: string;
  badgeText?: string;
  suggestions: AiSuggestionItem[];
  computeSourceLabel?: string;
  computeFooterText?: string;
}

export interface InsightsProps {
  user: { name: string; initial: string };
  data: InsightsData;
  activeNav?: NavKey;
  menuOpen?: boolean;
  onDeviceNote?: { title: string; subtitle: string };
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onRangeChange?: (range: InsightRange) => void;
}

export const INITIAL_INSIGHTS: InsightsData = {
  range: "week",
  seriesByRange: {
    day: [
      { hour: "08:00", minutes: 18 },
      { hour: "09:00", minutes: 46 },
      { hour: "10:00", minutes: 42 },
      { hour: "11:00", minutes: 28 },
      { hour: "12:00", minutes: 14 },
      { hour: "13:00", minutes: 12 },
      { hour: "14:00", minutes: 30 },
      { hour: "15:00", minutes: 35 },
      { hour: "16:00", minutes: 22 },
      { hour: "17:00", minutes: 16 },
      { hour: "18:00", minutes: 10 },
    ],
    week: [
      { hour: "08:00", minutes: 14 },
      { hour: "09:00", minutes: 40 },
      { hour: "10:00", minutes: 44 },
      { hour: "11:00", minutes: 23 },
      { hour: "12:00", minutes: 12 },
      { hour: "13:00", minutes: 10 },
      { hour: "14:00", minutes: 26 },
      { hour: "15:00", minutes: 31 },
      { hour: "16:00", minutes: 23 },
      { hour: "17:00", minutes: 15 },
      { hour: "18:00", minutes: 9 },
    ],
    month: [
      { hour: "08:00", minutes: 16 },
      { hour: "09:00", minutes: 38 },
      { hour: "10:00", minutes: 41 },
      { hour: "11:00", minutes: 27 },
      { hour: "12:00", minutes: 15 },
      { hour: "13:00", minutes: 13 },
      { hour: "14:00", minutes: 29 },
      { hour: "15:00", minutes: 33 },
      { hour: "16:00", minutes: 25 },
      { hour: "17:00", minutes: 17 },
      { hour: "18:00", minutes: 11 },
    ],
  },
  summaryHighlight: "Your best window is 09:00 to 11:00.",
  summaryNote: "Focus tends to dip between 12:00 and 14:00.",
  totalDrifts: 28,
  driftWindowLabel: "This week",
  distractions: [
    {
      id: "gaze",
      label: "Zoning out / gaze drift",
      count: 16,
      category: "gaze",
    },
    {
      id: "site",
      label: "Distracting tabs",
      count: 8,
      category: "site",
    },
    {
      id: "posture",
      label: "Away from desk",
      count: 4,
      category: "posture",
    },
  ],
  suggestions: [],
};

const RANGES: { key: InsightRange; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];

function categoryIcon(category: DistractionCategory) {
  switch (category) {
    case "gaze":
      return "👁";
    case "site":
      return "❐";
    case "posture":
      return "🏃";
    case "fatigue":
      return "⚡";
  }
}

function categoryBarColor(category: DistractionCategory) {
  switch (category) {
    case "gaze":
      return "bg-amber-400";
    case "site":
      return "bg-amber-400/80";
    case "posture":
    case "fatigue":
      return "bg-accent";
  }
}

export default function Insights({
  user,
  data,
  activeNav = "insights",
  menuOpen,
  onDeviceNote,
  onMenuToggle,
  onNavigate,
  onRangeChange,
}: InsightsProps) {
  const [range, setRange] = useState<InsightRange>(data.range);

  useEffect(() => {
    setRange(data.range);
  }, [data.range]);

  const handleRange = (next: InsightRange) => {
    setRange(next);
    onRangeChange?.(next);
  };

  const series = useMemo(
    () => data.seriesByRange[range] ?? [],
    [data.seriesByRange, range],
  );

  const peakPoint = useMemo(() => {
    if (series.length === 0) return { hour: "10:00", minutes: 0, index: 0 };
    let bestIdx = 0;
    for (let i = 1; i < series.length; i++) {
      if (series[i].minutes > series[bestIdx].minutes) bestIdx = i;
    }
    return { ...series[bestIdx], index: bestIdx };
  }, [series]);

  const chart = useMemo(() => {
    const W = 520;
    const H = 210;
    const padL = 36;
    const padR = 16;
    const padT = 28;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    // Skala mengikuti data asli (kelipatan 10m, minimal 10m) agar sesi pendek terlihat.
    const maxVal = Math.max(
      10,
      Math.ceil(Math.max(...series.map((p) => p.minutes), 0) / 10) * 10,
    );

    const pts = series.map((p, idx) => {
      const x =
        series.length <= 1
          ? padL + plotW / 2
          : padL + (idx / (series.length - 1)) * plotW;
      const y = padT + plotH - (p.minutes / maxVal) * plotH;
      return { x, y, ...p };
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");

    const areaPath =
      pts.length > 0
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : "";

    const peak = pts[peakPoint.index] ?? pts[0];
    const yTicks = Array.from(
      new Set([0, 1, 2, 3].map((i) => Math.round((maxVal / 3) * i))),
    );

    return { W, H, padL, padR, padT, padB, plotH, maxVal, pts, linePath, areaPath, peak, yTicks };
  }, [series, peakPoint.index]);

  // Jendela terbaik = 2 titik berurutan dengan total menit fokus tertinggi (dari data asli).
  const bestWindow = useMemo(() => {
    const live = series.filter((p) => p.minutes > 0);
    if (live.length === 0) return null;
    const toMin = (h: string) => Number(h.split(":")[0]) * 60 + Number(h.split(":")[1] ?? 0);
    const fmt = (m: number) =>
      `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    if (series.length < 2) return `${series[0].hour} – ${fmt(toMin(series[0].hour) + 60)}`;
    let best = 0;
    let bestSum = -1;
    for (let i = 0; i < series.length - 1; i++) {
      const sum = series[i].minutes + series[i + 1].minutes;
      if (sum > bestSum) {
        bestSum = sum;
        best = i;
      }
    }
    return `${series[best].hour} – ${fmt(toMin(series[best + 1].hour) + 60)}`;
  }, [series]);

  const maxDistraction = Math.max(
    1,
    ...data.distractions.map((d) => d.count),
  );
  const topTrigger = useMemo(() => {
    if (data.distractions.length === 0) return "None";
    const sorted = [...data.distractions].sort((a, b) => b.count - a.count);
    return sorted[0].count > 0 ? sorted[0].label : "None";
  }, [data.distractions]);

  return (
    <AppShell
      title="Insights"
      user={user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onDeviceNote={onDeviceNote}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
    >
      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-4 py-2 lg:grid-cols-[1.35fr_1fr]">
        {/* Left Card: Focus Pattern */}
        <section className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#121616]/90 p-5 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[0.6875rem] font-semibold tracking-wider text-accent uppercase">
                <Dot on />
                <span>FOCUS PATTERN</span>
              </div>

              <div className="inline-flex rounded-full border border-white/8 bg-black/35 p-0.5">
                {RANGES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => handleRange(r.key)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[0.6875rem] font-medium transition-colors ${
                      range === r.key
                        ? "bg-accent/20 text-accent"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <h2 className="mt-2 text-lg font-bold text-zinc-100">
              When you focus best
            </h2>
            <p className="mt-0.5 text-[0.75rem] text-zinc-400">
              {series.length === 0 ? (
                "No focus data for this range yet. Finish a focus session to see your pattern."
              ) : (
                <>
                  Your longest sessions happen around{" "}
                  <span className="font-semibold text-accent">
                    {peakPoint.hour}
                  </span>{" "}
                  ({Math.round(peakPoint.minutes)}m avg)
                </>
              )}
            </p>
          </div>

          <div className="my-4 w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chart.W} ${chart.H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="Focus pattern line chart"
            >
              <defs>
                <linearGradient id="insightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {chart.yTicks.map((tick) => {
                const y =
                  chart.padT +
                  chart.plotH -
                  (tick / chart.maxVal) * chart.plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={chart.padL}
                      y1={y}
                      x2={chart.W - chart.padR}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="1"
                    />
                    <text
                      x={chart.padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      fill="#71717a"
                      fontSize="10"
                    >
                      {tick}m
                    </text>
                  </g>
                );
              })}

              {chart.areaPath && (
                <path d={chart.areaPath} fill="url(#insightAreaGrad)" />
              )}
              {chart.linePath && (
                <path
                  d={chart.linePath}
                  fill="none"
                  stroke="#2dd4bf"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {chart.peak && (
                <g>
                  <line
                    x1={chart.peak.x}
                    y1={chart.peak.y}
                    x2={chart.peak.x}
                    y2={chart.padT + chart.plotH}
                    stroke="rgba(45,212,191,0.35)"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={chart.peak.x}
                    cy={chart.peak.y}
                    r="4.5"
                    fill="#0d1413"
                    stroke="#2dd4bf"
                    strokeWidth="2.5"
                  />
                  <rect
                    x={chart.peak.x - 18}
                    y={chart.peak.y - 24}
                    width="36"
                    height="17"
                    rx="8.5"
                    fill="#13332f"
                    stroke="rgba(45,212,191,0.45)"
                  />
                  <text
                    x={chart.peak.x}
                    y={chart.peak.y - 12.5}
                    textAnchor="middle"
                    fill="#2dd4bf"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {Math.round(chart.peak.minutes)}m
                  </text>
                </g>
              )}

              {chart.pts.map((p, i) => {
                if (i % 2 !== 0 && i !== chart.pts.length - 1) return null;
                return (
                  <text
                    key={p.hour}
                    x={p.x}
                    y={chart.H - 6}
                    textAnchor="middle"
                    fill="#71717a"
                    fontSize="10"
                  >
                    {p.hour}
                  </text>
                );
              })}
            </svg>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/6 bg-black/30 px-4 py-2.5 text-[0.75rem]">
            <span className="text-zinc-400">Best time for deep work</span>
            <span className="font-semibold text-zinc-100">
              {bestWindow ?? "No data yet"}
            </span>
          </div>
        </section>

        {/* Right Card: Distractions */}
        <section className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#121616]/90 p-5 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[0.6875rem] font-semibold tracking-wider text-amber-400 uppercase">
                <span className="inline-block size-1.5 rounded-full bg-amber-400" />
                <span>DISTRACTIONS</span>
              </div>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[0.6875rem] font-semibold text-zinc-200">
                {data.totalDrifts} drifts
              </span>
            </div>

            <h2 className="mt-2 text-lg font-bold text-zinc-100">
              What pulls you away
            </h2>
            <p className="mt-0.5 text-[0.75rem] text-zinc-400">
              Simple breakdown of what broke your focus
            </p>

            <div className="mt-5 grid gap-3">
              {data.distractions.map((item) => {
                const pct =
                  item.percent ??
                  Math.round((item.count / maxDistraction) * 100);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/6 bg-black/25 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-7 place-items-center rounded-lg bg-white/5 text-xs">
                          {categoryIcon(item.category)}
                        </span>
                        <span className="text-[0.8125rem] font-medium text-zinc-200">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[0.875rem] font-bold text-zinc-100">
                        {item.count}
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${categoryBarColor(
                          item.category,
                        )}`}
                        style={{ width: `${Math.max(6, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/6 pt-3.5 text-[0.75rem]">
            <span className="text-zinc-400">
              Most common trigger:{" "}
              <strong className="font-medium text-zinc-200">
                {topTrigger.split("/")[0].trim()}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate?.("settings")}
              className="cursor-pointer font-semibold text-accent transition-colors hover:text-accent/80"
            >
              Adjust sensitivity →
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
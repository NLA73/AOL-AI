import { useEffect, useMemo, useState } from "react";
import { AppShell, Dot, GlassCard, type NavKey } from "./Shell";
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
  totalDrifts: 34,
  driftWindowLabel: "34 drifts · 7d",
  distractions: [
    {
      id: "d1",
      label: "Head down for a while",
      count: 12,
      category: "gaze",
      percent: 86,
    },
    { id: "d2", label: "YouTube", count: 9, category: "site", percent: 68 },
    { id: "d3", label: "Instagram", count: 6, category: "site", percent: 52 },
    {
      id: "d4",
      label: "Looking away from the screen",
      count: 5,
      category: "posture",
      percent: 44,
    },
    {
      id: "d5",
      label: "Eyes closing",
      count: 2,
      category: "fatigue",
      percent: 26,
    },
  ],
  distractionFootnote:
    'Looking down can also mean taking notes. Tap "I was studying" on a nudge to refine these counts.',
  badgeText: "Based on your sessions",
  suggestions: [
    {
      id: "s1",
      title: "Do your hardest task at 09:00",
      description:
        "Your focus peaks between 09:00 and 11:00 — schedule deep writing or problem-solving here.",
      highlighted: true,
    },
    {
      id: "s2",
      title: "Try 30-minute focus blocks",
      description:
        "Your attention tends to drift around 35 minutes. Shorter blocks keep momentum steady.",
    },
    {
      id: "s3",
      title: "Keep 12:00–14:00 for light work",
      description:
        "Review notes, reply to messages, or organize tasks during your midday energy dip.",
    },
  ],
  computeSourceLabel: "On-device",
  computeFooterText: "All patterns are computed locally on your device.",
};

/** Keadaan awal tanpa data sama sekali: semua kosong, tidak ada angka contoh. */
export const EMPTY_INSIGHTS: InsightsData = {
  range: "week",
  seriesByRange: { day: [], week: [], month: [] },
  totalDrifts: 0,
  driftWindowLabel: "0 drifts · 7d",
  distractions: [],
  suggestions: [],
  computeSourceLabel: "On-device",
  computeFooterText: "All patterns are computed locally on your device.",
};

export function applyAiAnalysisToInsights(
  current: InsightsData,
  payload: {
    range?: InsightRange;
    series?: FocusHourPoint[];
    distractions?: DistractionItem[];
    suggestions?: AiSuggestionItem[];
    driftWindowLabel?: string;
    badgeText?: string;
  },
): InsightsData {
  const targetRange = payload.range ?? current.range;
  const nextSeriesByRange = payload.series
    ? { ...current.seriesByRange, [targetRange]: payload.series }
    : current.seriesByRange;

  const activeSeries = nextSeriesByRange[targetRange] ?? [];
  const peakPoint = activeSeries.reduce<FocusHourPoint | null>(
    (best, pt) => (!best || pt.minutes > best.minutes ? pt : best),
    null,
  );

  const nextDistractions = payload.distractions ?? current.distractions;
  const computedTotalDrifts = nextDistractions.reduce(
    (acc, item) => acc + item.count,
    0,
  );

  return {
    ...current,
    range: targetRange,
    seriesByRange: nextSeriesByRange,
    peakBadgeText: peakPoint
      ? `${Math.round(peakPoint.minutes)}m peak · ${peakPoint.hour}`
      : current.peakBadgeText,
    totalDrifts: computedTotalDrifts,
    driftWindowLabel:
      payload.driftWindowLabel ??
      `${computedTotalDrifts} drifts · ${targetRange === "day" ? "24h" : targetRange === "week" ? "7d" : "30d"}`,
    distractions: nextDistractions,
    suggestions: payload.suggestions ?? current.suggestions,
    badgeText: payload.badgeText ?? current.badgeText,
  };
}

function straightLinePath(pts: [number, number][]) {
  if (!pts.length) return "";
  return pts
    .map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x},${y}`)
    .join(" ");
}

function DistractionIcon({ category }: { category: DistractionCategory }) {
  const base =
    category === "gaze" || category === "site"
      ? "border-amber-400/25 bg-amber-400/12 text-amber-300"
      : category === "posture"
        ? "border-accent/25 bg-accent/12 text-accent"
        : "border-white/12 bg-white/6 text-zinc-300";

  return (
    <span
      className={`grid size-4 shrink-0 place-items-center rounded-full border ${base}`}
    >
      <i className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

function FocusCurveChart({ series }: { series: FocusHourPoint[] }) {
  const W = 720;
  const H = 104;
  const PAD_X = 22;
  const PAD_TOP = 16;
  const PAD_BOTTOM = 8;

  const { maxY, ticks, pts, peakIdx, linePath, areaPath } = useMemo(() => {
    if (!series.length) {
      return {
        maxY: 50,
        ticks: [0, 10, 20, 30, 40, 50],
        pts: [] as [number, number][],
        peakIdx: 0,
        linePath: "",
        areaPath: "",
      };
    }

    const rawMax = Math.max(...series.map((s) => s.minutes), 10);
    const niceMax = Math.max(50, Math.ceil(rawMax / 10) * 10);
    const step = niceMax / 5;
    const ticks = [0, step, step * 2, step * 3, step * 4, niceMax];

    const plotW = W - PAD_X * 2;
    const plotH = H - PAD_TOP - PAD_BOTTOM;

    const coords: [number, number][] = series.map((pt, idx) => {
      const x =
        series.length > 1 ? PAD_X + (idx * plotW) / (series.length - 1) : W / 2;
      const ratio = Math.max(0, Math.min(1, pt.minutes / niceMax));
      const y = PAD_TOP + plotH - ratio * plotH;
      return [x, y];
    });

    const pIdx = series.reduce(
      (best, item, i) => (item.minutes > series[best].minutes ? i : best),
      0,
    );

    const straight = straightLinePath(coords);
    const baselineY = PAD_TOP + plotH;
    const area =
      coords.length > 1
        ? `${straight} L${coords[coords.length - 1][0]},${baselineY} L${coords[0][0]},${baselineY} Z`
        : "";

    return {
      maxY: niceMax,
      ticks,
      pts: coords,
      peakIdx: pIdx,
      linePath: straight,
      areaPath: area,
    };
  }, [series]);

  if (!series.length) {
    return (
      <div className="my-1 rounded-xl border border-white/8 bg-black/25 py-4 text-center text-[0.5625rem] text-muted">
        Belum ada data analisis fokus untuk rentang ini.
      </div>
    );
  }

  const peakItem = series[peakIdx];
  const [peakX, peakY] = pts[peakIdx];

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-[1.75rem_1fr] items-stretch gap-1.5">
        <div className="flex flex-col justify-between py-0.5 text-right text-[0.4688rem] leading-none text-muted">
          {[...ticks].reverse().map((val) => (
            <span key={val}>{Math.round(val)}m</span>
          ))}
        </div>

        <div className="relative h-20 w-full">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="size-full overflow-visible"
            role="img"
            aria-label="Average focused minutes per hour"
          >
            <defs>
              <linearGradient id="insightsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.26" />
                <stop offset="70%" stopColor="#2dd4bf" stopOpacity="0.07" />
                <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {ticks.map((val, i) => {
              const y =
                PAD_TOP +
                (H - PAD_TOP - PAD_BOTTOM) * (1 - val / Math.max(maxY, 1));
              return (
                <line
                  key={`h-${i}`}
                  x1={0}
                  x2={W}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            {pts.map(([x], i) => (
              <line
                key={`v-${i}`}
                x1={x}
                x2={x}
                y1={PAD_TOP - 4}
                y2={H - PAD_BOTTOM}
                stroke={
                  i === peakIdx
                    ? "rgba(45,212,191,0.25)"
                    : "rgba(255,255,255,0.045)"
                }
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}

            {areaPath && <path d={areaPath} fill="url(#insightsAreaGrad)" />}

            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="1.75"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {pts.map(([x, y], i) => {
            const isPeak = i === peakIdx;
            return (
              <div
                key={series[i].hour}
                title={`${series[i].hour}: ${series[i].minutes}m`}
                style={{
                  left: `${(x / W) * 100}%`,
                  top: `${(y / H) * 100}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  isPeak
                    ? "size-2 border-2 border-accent bg-zinc-950 shadow-[0_0_8px_rgba(45,212,191,.8)]"
                    : "size-1.5 bg-accent/90"
                }`}
              />
            );
          })}

          {pts[peakIdx] && (
            <span
              style={{
                left: `${Math.min(Math.max((peakX / W) * 100, 8), 92)}%`,
                top: `calc(${(peakY / H) * 100}% - 0.85rem)`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-[0.4688rem] font-semibold text-accent"
            >
              {peakItem.minutes}m
            </span>
          )}
        </div>
      </div>

      <div className="mt-0.5 grid grid-cols-[1.75rem_1fr] gap-1.5">
        <span />
        <div className="flex justify-between px-1 text-[0.4688rem] text-muted">
          {series.map((pt, i) => (
            <span
              key={pt.hour}
              className={i === peakIdx ? "font-semibold text-accent" : ""}
            >
              {pt.hour}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const RANGE_TABS: { key: InsightRange; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];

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
  const [selectedRange, setSelectedRange] = useState<InsightRange>(data.range);

  useEffect(() => {
    setSelectedRange(data.range);
  }, [data.range]);

  const handleSelectRange = (nextRange: InsightRange) => {
    setSelectedRange(nextRange);
    onRangeChange?.(nextRange);
  };

  const activeSeries = data.seriesByRange[selectedRange] ?? [];
  const maxDriftCount = Math.max(...data.distractions.map((d) => d.count), 1);

  const computedPeak = useMemo(() => {
    if (data.peakBadgeText) return data.peakBadgeText;
    if (!activeSeries.length) return undefined;
    const peak = activeSeries.reduce((best, cur) =>
      cur.minutes > best.minutes ? cur : best,
    );
    return `${Math.round(peak.minutes)}m peak · ${peak.hour}`;
  }, [activeSeries, data.peakBadgeText]);

  return (
    <AppShell
      title="Insights"
      user={user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onDeviceNote={onDeviceNote}
    >
      <main className="flex flex-1 flex-col gap-2">
        {/* Top Card: Focus Curve */}
        <GlassCard className="flex flex-col gap-1.5 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h2 className="text-[0.6875rem] font-semibold leading-tight text-zinc-100">
                  When you focus best
                </h2>
                <p className="text-[0.5rem] text-muted">
                  Average focused minutes in each hour of the day.
                </p>
              </div>
              {computedPeak && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/12 px-2 py-0.5 text-[0.5rem] font-medium text-accent">
                  <Dot />
                  {computedPeak}
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label="Time range"
              className="inline-flex items-center rounded-full border border-white/10 bg-black/35 p-0.5"
            >
              {RANGE_TABS.map((tab) => {
                const active = selectedRange === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleSelectRange(tab.key)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[0.5rem] font-semibold transition-colors ${
                      active
                        ? "bg-accent/22 text-accent"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <FocusCurveChart series={activeSeries} />

          {(data.summaryHighlight || data.summaryNote) && (
            <p className="border-t border-white/6 pt-1 text-[0.5312rem] text-zinc-300">
              {data.summaryHighlight && (
                <strong className="font-semibold text-accent">
                  {data.summaryHighlight}{" "}
                </strong>
              )}
              {data.summaryNote}
            </p>
          )}
        </GlassCard>

        {/* Bottom 2-Column Grid */}
        <div className="grid flex-1 grid-cols-1 gap-2 lg:grid-cols-2">
          {/* Left: What pulls you away */}
          <GlassCard className="flex flex-col gap-1.5 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[0.6562rem] font-semibold leading-tight text-zinc-100">
                  What pulls you away
                </h2>
                <p className="text-[0.5rem] text-muted">
                  Times your attention drifted this week.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[0.5rem] text-zinc-300">
                {data.driftWindowLabel}
              </span>
            </div>

            <div className="grid gap-1">
              {data.distractions.length === 0 && (
                <div className="grid place-items-center rounded-lg border border-dashed border-white/10 bg-black/20 px-3 py-6 text-center">
                  <p className="text-[0.5625rem] font-semibold text-zinc-200">
                    Belum ada gangguan tercatat
                  </p>
                  <p className="mt-0.5 text-[0.5rem] text-muted">
                    Setelah beberapa sesi fokus, hal yang menarik perhatianmu
                    muncul di sini.
                  </p>
                </div>
              )}
              {data.distractions.map((item) => {
                const widthPct =
                  item.percent ??
                  Math.max(12, Math.round((item.count / maxDriftCount) * 100));
                const isAmberBar =
                  item.category === "gaze" || item.category === "site";

                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-white/8 bg-black/25 px-2 py-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <DistractionIcon category={item.category} />
                        <span className="truncate text-[0.5625rem] font-medium text-zinc-100">
                          {item.label}
                        </span>
                      </div>
                      <span className="shrink-0 text-[0.5625rem] font-semibold tabular-nums text-zinc-200">
                        {item.count}
                      </span>
                    </div>

                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(4, widthPct))}%`,
                        }}
                        className={`h-full rounded-full ${
                          isAmberBar ? "bg-amber-400/85" : "bg-accent/85"
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {data.distractionFootnote && data.distractions.length > 0 && (
              <div className="mt-auto rounded-lg border border-white/8 bg-black/30 px-2 py-1 text-[0.4688rem] leading-tight text-muted">
                {data.distractionFootnote}
              </div>
            )}
          </GlassCard>

          {/* Right: Suggestions */}
          <GlassCard className="flex flex-col gap-1.5 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[0.6562rem] font-semibold leading-tight text-zinc-100">
                  Suggestions
                </h2>
                <p className="text-[0.5rem] text-muted">
                  Small adjustments tailored to your focus curve.
                </p>
              </div>
              {data.badgeText && data.suggestions.length > 0 && (
                <span className="shrink-0 rounded-full border border-accent/35 bg-accent/12 px-2 py-0.5 text-[0.5rem] font-medium text-accent">
                  {data.badgeText}
                </span>
              )}
            </div>

            <div className="grid gap-1.5">
              {data.suggestions.length === 0 && (
                <div className="grid place-items-center rounded-lg border border-dashed border-white/10 bg-black/20 px-3 py-6 text-center">
                  <p className="text-[0.5625rem] font-semibold text-zinc-200">
                    Belum cukup data untuk saran
                  </p>
                  <p className="mt-0.5 text-[0.5rem] text-muted">
                    Selesaikan beberapa sesi fokus dulu, nanti saran muncul di
                    sini.
                  </p>
                </div>
              )}
              {data.suggestions.map((sug, idx) => {
                const activeCard = Boolean(sug.highlighted || idx === 0);
                return (
                  <article
                    key={sug.id}
                    className={`rounded-lg border px-2.5 py-1.5 ${
                      activeCard
                        ? "border-accent/40 bg-accent/[0.06]"
                        : "border-white/8 bg-black/25"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-full text-[0.4688rem] font-semibold ${
                          activeCard
                            ? "border border-accent/50 bg-accent/18 text-accent"
                            : "border border-white/12 bg-white/6 text-zinc-300"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[0.5625rem] font-semibold leading-tight text-zinc-100">
                          {sug.title}
                        </h3>
                        <p className="mt-0.5 text-[0.5rem] leading-snug text-muted">
                          {sug.description}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {(data.computeFooterText || data.computeSourceLabel) && (
              <div className="mt-auto flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/30 px-2 py-1 text-[0.5rem]">
                <span className="text-muted">{data.computeFooterText}</span>
                {data.computeSourceLabel && (
                  <span className="shrink-0 font-semibold text-accent">
                    {data.computeSourceLabel}
                  </span>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      </main>
    </AppShell>
  );
}

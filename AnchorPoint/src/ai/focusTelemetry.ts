import type {
  AiSuggestionItem,
  DistractionItem,
  FocusHourPoint,
  InsightRange,
  InsightsData,
} from "../Insights";

export type AttentionState = "focused" | "zoning_out" | "distracted" | "away";

export interface AiAnalysisSample {
  id: string;
  timestamp: number;
  dateIso: string;
  dayLabel: string;
  cameraGazeScore: number;
  screenRelevance: number;
  focusScore: number;
  state: AttentionState;
  durationSec: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Fokus 7 hari terakhir (hari ini + 6 hari sebelumnya). Hari tanpa data bernilai 0. */
export function buildFocusChartFromSamples(
  samples: AiAnalysisSample[],
  nowMs: number = Date.now(),
) {
  if (!samples.length) {
    return {
      totalHours: 0,
      totalMinutes: 0,
      peakLabel: "0.0h · No AI data yet",
      series: [] as { day: string; value: number }[],
    };
  }

  const days: { label: string; iso: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - i);
    const mm = pad2(d.getMonth() + 1);
    const dd = pad2(d.getDate());
    days.push({ label: `${mm}-${dd}`, iso: `${d.getFullYear()}-${mm}-${dd}` });
  }

  const secondsByIso = new Map<string, number>();
  for (const s of samples) {
    if (s.state !== "focused" && s.focusScore < 60) continue;
    secondsByIso.set(
      s.dateIso,
      (secondsByIso.get(s.dateIso) ?? 0) + s.durationSec,
    );
  }

  const series = days.map((d) => ({
    day: d.label,
    value: Number(((secondsByIso.get(d.iso) ?? 0) / 3600).toFixed(3)),
  }));
  const totalSeconds = days.reduce(
    (sum, d) => sum + (secondsByIso.get(d.iso) ?? 0),
    0,
  );

  const peak = series.reduce(
    (best, cur) => (cur.value > best.value ? cur : best),
    series[0],
  );
  const peakLabel =
    peak.value <= 0
      ? "0.0h · No peak"
      : peak.value < 1
        ? `${Math.max(1, Math.round(peak.value * 60))}m · ${peak.day} (peak)`
        : `${peak.value.toFixed(1)}h · ${peak.day} (peak)`;

  return {
    totalHours: Number((totalSeconds / 3600).toFixed(1)),
    totalMinutes: Math.round(totalSeconds / 60),
    peakLabel,
    series,
  };
}

const HOURS_SLOT = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

function filterSamplesByRange(
  samples: AiAnalysisSample[],
  range: InsightRange,
  nowMs: number,
): AiAnalysisSample[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const maxAgeMs =
    range === "day" ? dayMs : range === "week" ? 7 * dayMs : 30 * dayMs;
  const cutoff = nowMs - maxAgeMs;
  return samples.filter((s) => s.timestamp >= cutoff);
}

/** Jam 08:00–18:00 sebagai dasar, diperlebar kalau ada sample di luar jam itu. */
function hourSlotsFor(samples: AiAnalysisSample[]): string[] {
  const hrs = samples.map((s) => new Date(s.timestamp).getHours());
  const lo = Math.min(8, ...hrs);
  const hi = Math.max(18, ...hrs);
  return Array.from({ length: hi - lo + 1 }, (_, i) => `${pad2(lo + i)}:00`);
}

function buildHourlyMinutes(
  samples: AiAnalysisSample[],
  range: InsightRange,
  slots: string[] = HOURS_SLOT,
): FocusHourPoint[] {
  const buckets = new Map<string, { focusedSec: number; days: Set<string> }>();
  for (const h of slots) {
    buckets.set(h, { focusedSec: 0, days: new Set<string>() });
  }

  for (const s of samples) {
    const key = `${pad2(new Date(s.timestamp).getHours())}:00`;
    const slot = buckets.get(key);
    if (!slot) continue;

    slot.days.add(s.dateIso);
    if (s.state === "focused" || s.focusScore >= 60) {
      slot.focusedSec += Math.max(0, s.durationSec);
    }
  }

  const divisorDays = range === "day" ? 1 : range === "week" ? 7 : 30;

  return slots.map((hour) => {
    const slot = buckets.get(hour)!;
    const activeDivisor =
      range === "day"
        ? 1
        : Math.max(1, Math.min(divisorDays, slot.days.size || 1));
    const avgMinutes = Number(
      (slot.focusedSec / 60 / activeDivisor).toFixed(1),
    );
    return { hour, minutes: avgMinutes };
  });
}

function buildDistractionsFromSamples(
  samples: AiAnalysisSample[],
): DistractionItem[] {
  let awayCount = 0;
  let distractedCount = 0;
  let zoningCount = 0;

  for (const s of samples) {
    if (s.state === "away") awayCount += 1;
    else if (s.state === "distracted") distractedCount += 1;
    else if (s.state === "zoning_out") zoningCount += 1;
  }

  const rawItems: Omit<DistractionItem, "percent">[] = [
    {
      id: "ai-d-zoning",
      label: "Zoning out / gaze drift",
      count: zoningCount,
      category: "gaze",
    },
    {
      id: "ai-d-distracted",
      label: "Distracting tab or hidden tab",
      count: distractedCount,
      category: "site",
    },
    {
      id: "ai-d-away",
      label: "Away from camera",
      count: awayCount,
      category: "posture",
    },
  ];

  const maxCount = Math.max(...rawItems.map((i) => i.count), 1);

  return rawItems.map((item) => ({
    ...item,
    percent:
      item.count > 0
        ? Math.max(15, Math.round((item.count / maxCount) * 100))
        : 0,
  }));
}

function buildSuggestionsFromSamples(
  samples: AiAnalysisSample[],
  series: FocusHourPoint[],
  distractions: DistractionItem[],
): AiSuggestionItem[] {
  if (!samples.length) {
    return [
      {
        id: "ai-s-empty",
        title: "Start a focus session to collect AI telemetry",
        description:
          "Run the focus timer so AnchorPoint can measure your hourly focus curve and attention drifts locally.",
        highlighted: true,
      },
    ];
  }

  const peakPoint = series.reduce<FocusHourPoint | null>(
    (best, cur) => (!best || cur.minutes > best.minutes ? cur : best),
    null,
  );

  const topDrift = [...distractions].sort((a, b) => b.count - a.count)[0];
  const focusedSamples = samples.filter(
    (s) => s.state === "focused" || s.focusScore >= 60,
  ).length;
  const focusRatioPct = Math.round((focusedSamples / samples.length) * 100);

  return [
    {
      id: "ai-s-1",
      title:
        peakPoint && peakPoint.minutes > 0
          ? `Peak focus around ${peakPoint.hour}`
          : `Current focus consistency: ${focusRatioPct}%`,
      description:
        peakPoint && peakPoint.minutes > 0
          ? `Highest recorded focus rate is near ${peakPoint.hour} (${peakPoint.minutes}m avg). Schedule demanding tasks here.`
          : `Based on ${samples.length} local samples (${focusedSamples} focused). Keep running sessions to refine hourly peaks.`,
      highlighted: true,
    },
    {
      id: "ai-s-2",
      title:
        topDrift && topDrift.count > 0
          ? `Reduce "${topDrift.label}" (${topDrift.count}x)`
          : "Maintain steady focus blocks",
      description:
        topDrift && topDrift.count > 0
          ? "This signal appeared most often during your recorded focus intervals."
          : "No attention drift samples recorded yet in this window.",
    },
    {
      id: "ai-s-3",
      title: "100% on-device processing",
      description:
        "Camera frames and screen relevance signals stay in your local browser storage.",
    },
  ];
}

export function buildInsightsFromSamples(
  allSamples: AiAnalysisSample[],
  range: InsightRange = "week",
  nowMs: number = Date.now(),
): InsightsData {
  const scoped = filterSamplesByRange(allSamples, range, nowMs);
  const slots = hourSlotsFor(allSamples);
  const seriesFor = (r: InsightRange) =>
    buildHourlyMinutes(filterSamplesByRange(allSamples, r, nowMs), r, slots);

  const rawSeries: Record<InsightRange, FocusHourPoint[]> = {
    day: seriesFor("day"),
    week: seriesFor("week"),
    month: seriesFor("month"),
  };
  const series = rawSeries[range];

  // Tanpa menit fokus sama sekali → kirim kosong supaya UI menampilkan keadaan kosong
  const visible = (s: FocusHourPoint[]) =>
    s.some((p) => p.minutes > 0) ? s : [];
  // Hanya gangguan yang benar-benar terjadi
  const distractions = buildDistractionsFromSamples(scoped).filter(
    (d) => d.count > 0,
  );
  const totalDrifts = distractions.reduce((sum, d) => sum + d.count, 0);

  const peakPoint = series.reduce<FocusHourPoint | null>(
    (best, cur) => (!best || cur.minutes > best.minutes ? cur : best),
    null,
  );
  const windowSuffix =
    range === "day" ? "24h" : range === "week" ? "7d" : "30d";
  const hasPeak = Boolean(peakPoint && peakPoint.minutes > 0);

  return {
    range,
    seriesByRange: {
      day: visible(rawSeries.day),
      week: visible(rawSeries.week),
      month: visible(rawSeries.month),
    },
    peakBadgeText: hasPeak
      ? `${peakPoint!.minutes}m peak · ${peakPoint!.hour}`
      : undefined,
    summaryHighlight: hasPeak
      ? `Highest recorded focus hour is ${peakPoint!.hour}.`
      : scoped.length > 0
        ? `${scoped.length} AI samples recorded, but no focused minutes yet.`
        : "No AI focus data recorded yet.",
    summaryNote:
      scoped.length > 0
        ? `Computed from ${scoped.length} local samples (${totalDrifts} drift detections).`
        : "Start Focus Timer to record live telemetry samples.",
    totalDrifts,
    driftWindowLabel: `${totalDrifts} drifts · ${windowSuffix}`,
    distractions,
    distractionFootnote:
      "Counts come directly from recorded AiAnalysisSample states (zoning_out, distracted, away).",
    badgeText: scoped.length > 0 ? `${scoped.length} samples` : undefined,
    suggestions: buildSuggestionsFromSamples(scoped, series, distractions),
    computeSourceLabel: "On-device AI",
    computeFooterText: `Total stored samples: ${allSamples.length} · All patterns are computed locally on your device.`,
  };
}

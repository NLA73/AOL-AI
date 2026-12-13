import type {
  AiSuggestionItem,
  DistractionCategory,
  DistractionItem,
  FocusHourPoint,
  InsightRange,
  InsightsData,
  TelemetrySampleInput,
} from "../../types/domain.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/**
 * Returns the hour (0..23) of a sample timestamp adjusted by optional client tzOffsetMinutes
 * (matching Date.prototype.getTimezoneOffset(): e.g., UTC+7 -> -420, UTC-5 -> 300).
 * Defaults to UTC when tzOffsetMinutes is omitted.
 */
function getSampleHour(timestampMs: number, tzOffsetMinutes?: number): number {
  const adjustedMs =
    typeof tzOffsetMinutes === "number"
      ? timestampMs - tzOffsetMinutes * 60_000
      : timestampMs;
  return new Date(adjustedMs).getUTCHours();
}

function filterSamplesByRange(
  samples: TelemetrySampleInput[],
  range: InsightRange,
  nowMs: number,
): TelemetrySampleInput[] {
  const maxAgeMs =
    range === "day" ? DAY_MS : range === "week" ? 7 * DAY_MS : 30 * DAY_MS;
  const cutoff = nowMs - maxAgeMs;
  return samples.filter((s) => s.timestamp >= cutoff);
}

/** Baseline 08:00–18:00 slots expanded when samples fall outside that window. */
function hourSlotsFor(
  samples: TelemetrySampleInput[],
  tzOffsetMinutes?: number,
): string[] {
  const hrs = samples.map((s) => getSampleHour(s.timestamp, tzOffsetMinutes));
  const lo = Math.min(8, ...hrs);
  const hi = Math.max(18, ...hrs);
  return Array.from({ length: hi - lo + 1 }, (_, i) => `${pad2(lo + i)}:00`);
}

function buildHourlyMinutes(
  samples: TelemetrySampleInput[],
  range: InsightRange,
  slots: string[],
  tzOffsetMinutes?: number,
): FocusHourPoint[] {
  const buckets = new Map<string, { focusedSec: number; days: Set<string> }>();
  for (const h of slots) {
    buckets.set(h, { focusedSec: 0, days: new Set<string>() });
  }

  for (const s of samples) {
    const key = `${pad2(getSampleHour(s.timestamp, tzOffsetMinutes))}:00`;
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
  samples: TelemetrySampleInput[],
): DistractionItem[] {
  let zoningCount = 0;
  let genericSiteCount = 0;
  let awayCount = 0;
  let fatigueCount = 0;
  const domainCounts = new Map<string, number>();

  for (const s of samples) {
    // Respect false-alarm feedback ("I was studying")
    if (s.user_feedback === "studying") continue;

    const isFatigue =
      s.event_type === "fatigue" ||
      Boolean(s.metadata && s.metadata.fatigue === true);

    if (isFatigue) {
      fatigueCount += 1;
      continue;
    }

    if (s.state === "away") {
      awayCount += 1;
    } else if (s.state === "distracted") {
      if (s.domain) {
        domainCounts.set(s.domain, (domainCounts.get(s.domain) ?? 0) + 1);
      } else {
        genericSiteCount += 1;
      }
    } else if (s.state === "zoning_out") {
      zoningCount += 1;
    }
  }

  const rawItems: Omit<DistractionItem, "percent">[] = [];

  if (zoningCount > 0) {
    rawItems.push({
      id: "ai-d-zoning",
      label: "Zoning out / gaze drift",
      count: zoningCount,
      category: "gaze",
    });
  }

  const sortedDomains = [...domainCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  for (const [domain, count] of sortedDomains) {
    rawItems.push({
      id: `ai-d-site-${domain}`,
      label: domain,
      count,
      category: "site" satisfies DistractionCategory,
    });
  }

  if (genericSiteCount > 0) {
    rawItems.push({
      id: "ai-d-distracted",
      label: "Distracting tab or hidden tab",
      count: genericSiteCount,
      category: "site",
    });
  }

  if (awayCount > 0) {
    rawItems.push({
      id: "ai-d-away",
      label: "Away from camera",
      count: awayCount,
      category: "posture",
    });
  }

  if (fatigueCount > 0) {
    rawItems.push({
      id: "ai-d-fatigue",
      label: "Eyes closing / fatigue",
      count: fatigueCount,
      category: "fatigue",
    });
  }

  rawItems.sort((a, b) => b.count - a.count);

  const maxCount = Math.max(...rawItems.map((i) => i.count), 1);

  return rawItems.map((item) => ({
    ...item,
    percent: Math.max(15, Math.round((item.count / maxCount) * 100)),
  }));
}

function buildSuggestionsFromSamples(
  samples: TelemetrySampleInput[],
  series: FocusHourPoint[],
  distractions: DistractionItem[],
): AiSuggestionItem[] {
  if (!samples.length) {
    return [
      {
        id: "ai-s-empty",
        title: "Start a focus session to collect AI telemetry",
        description:
          "Run the focus timer so AnchorPoint can measure your hourly focus curve and attention drifts.",
        highlighted: true,
      },
    ];
  }

  const peakPoint = series.reduce<FocusHourPoint | null>(
    (best, cur) => (!best || cur.minutes > best.minutes ? cur : best),
    null,
  );

  const topDrift = distractions[0];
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
          : `Based on ${samples.length} synced samples (${focusedSamples} focused). Keep running sessions to refine hourly peaks.`,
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
      title: "Privacy-first telemetry sync",
      description:
        "Only lightweight attention metrics are synced — raw camera video never leaves your device.",
    },
  ];
}

export function buildInsightsData(
  allSamples: TelemetrySampleInput[],
  range: InsightRange = "week",
  options: { nowMs?: number; tzOffsetMinutes?: number } = {},
): InsightsData {
  const nowMs = options.nowMs ?? Date.now();
  const tzOffsetMinutes = options.tzOffsetMinutes;

  const scoped = filterSamplesByRange(allSamples, range, nowMs);
  const slots = hourSlotsFor(allSamples, tzOffsetMinutes);

  const seriesFor = (r: InsightRange) =>
    buildHourlyMinutes(
      filterSamplesByRange(allSamples, r, nowMs),
      r,
      slots,
      tzOffsetMinutes,
    );

  const rawSeries: Record<InsightRange, FocusHourPoint[]> = {
    day: seriesFor("day"),
    week: seriesFor("week"),
    month: seriesFor("month"),
  };

  const visible = (s: FocusHourPoint[]) =>
    s.some((p) => p.minutes > 0) ? s : [];

  const series = rawSeries[range];
  const distractions = buildDistractionsFromSamples(scoped);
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
        ? `Computed from ${scoped.length} synced samples (${totalDrifts} drift detections).`
        : "Start Focus Timer to record live telemetry samples.",
    totalDrifts,
    driftWindowLabel: `${totalDrifts} drifts · ${windowSuffix}`,
    distractions,
    distractionFootnote:
      "Counts come from recorded telemetry states and exclude samples marked 'I was studying'.",
    badgeText: scoped.length > 0 ? `${scoped.length} samples` : undefined,
    suggestions: buildSuggestionsFromSamples(scoped, series, distractions),
    computeSourceLabel: "AnchorPoint Cloud",
    computeFooterText: `Total synced samples (30d): ${allSamples.length} · Camera video never leaves your device.`,
  };
}

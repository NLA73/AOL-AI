import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import AuthModal from "./AuthModal";
import LoginPage from "./LoginPage";
import {
  buildFocusChartFromSamples,
  buildInsightsFromSamples,
  type AiAnalysisSample,
} from "./ai/focusTelemetry";
import {
  AttentionNotification,
  showNotification,
} from "./ai/AttentionNotification";
import type { DistractionReason, SessionSummary } from "./ai/attentionTypes";
import {
  DISTRACTION_REASON_LABELS,
  useAttentionMonitor,
} from "./ai/useAttentionMonitor";
import { queryActiveTabContext } from "./ai/tabClassifier";
import { LocalAttentionAnalyzer } from "./ai/visionAndScreenAnalyzer";
import {
  AUTH_SESSION_STORAGE_KEY,
  authLogout,
  createTaskApi,
  deleteTaskApi,
  fetchInsightsApi,
  fetchMe,
  fetchSettingsApi,
  fetchTasks,
  isUuid,
  loadStoredSessionAsync,
  patchSettingsApi,
  patchTaskApi,
  postTelemetryBatch,
  putSettingsApi,
  readStoredSession,
  replaceTaskApi,
  subscribeAuthSession,
  syncInMemorySession,
  type AuthSession,
  type ProfileResponse,
  type TelemetrySamplePayload,
} from "./lib/api";
import {
  createNudgeEngineState,
  evaluateNudge,
  clampDriftAfterSec,
  evaluateSiteDrift,
  forgiveLastDrift,
  snoozeEngine,
} from "./nudge/nudgeEngine";
import NudgeWindow, { isNudgeWindow } from "./nudge/nudgeWindow";
import { hideNudge, showNudge } from "./nudge/overlay";
import {
  playChime,
  showBrowserNotification,
  unlockAlerts,
} from "./nudge/alert";
import {
  NUDGE_KEYS,
  type NudgeAction,
  type NudgeActionMessage,
  type NudgePayload,
} from "./nudge/types";
import Dashboard, { type DashboardData } from "./Dashboard";
import FocusTimer, { type SessionPhase, type TimerMode } from "./FocusTimer";
import Insights, { type InsightRange, type InsightsData } from "./Insights";
import PopUp, { type PopupSettingsLike } from "./Pop-Up";
import Settings, {
  DEFAULT_SETTINGS as DEFAULT_SETTINGS_DATA,
  type SettingsData,
} from "./Settings";
import {
  AuthBarProvider,
  GlassModal,
  ROUND_BTN,
  SMOOTH_TRANSITION,
  type AuthBarContextValue,
  type NavKey,
} from "./Shell";
import TodoList, {
  INITIAL_TODO_TASKS,
  computeEndTime,
  getLocalTodayIso,
  type TodoFilterCategory,
  type TodoTaskItem,
} from "./TodoList";

export interface AppSettingsState extends PopupSettingsLike {
  attentionCheck: boolean;
  fiveSecondPause: boolean;
  brownNoise: boolean;
  nudgesAvoided: number;
}

interface TimerSnapshot {
  timerMode: TimerMode;
  timerPhase: SessionPhase;
  selectedTaskId: string;
  customMinutes: number;
  customBreakMinutes: number;
  remainingSeconds: number;
  timerLocked: boolean;
  timerRunning: boolean;
  targetEndTime: number | null;
  updatedAt: number;
  senderId?: string;
}

const STORAGE_KEYS = {
  tasks: "anchorpoint.todo.tasks.v1",
  settings: "anchorpoint.settings.v1",
  settingsData: "anchorpoint.settingsData.v1",
  timer: "anchorpoint.timer.v1",
  aiSamples: "anchorpoint.ai.samples.v1",
} as const;

const CHANNEL_NAME = "anchorpoint-sync-v1";

const DEFAULT_USER = {
  name: "Maya",
  initial: "M",
};

const DEFAULT_SETTINGS: AppSettingsState = {
  attentionCheck: true,
  fiveSecondPause: true,
  brownNoise: false,
  nudgesAvoided: 4,
};

const BASE_DASHBOARD_DATA: DashboardData = {
  user: DEFAULT_USER,
  taskProgress: {
    percent: 20,
    caption: "of scheduled tasks done",
  },
  stats: {
    inProgress: 1,
    completed: 1,
    upNext: 4,
  },
  session: {
    tag: "Deep Focus",
    window: "10:00 – 10:30",
    title: "Annotate Cognitive Load Paper",
    remainingSeconds: 1800,
    percentLeft: 100,
  },
  focus: {
    totalHours: 0,
    rangeLabel: "This Week",
    peakLabel: "0.0h · No AI data yet",
    series: [],
  },
  tasks: [
    {
      id: "q-1",
      time: "09:00",
      title: "Literature synthesis notes",
      tag: "Deep",
      variant: "deep",
      action: "Start",
      active: true,
    },
    {
      id: "q-2",
      time: "11:00",
      title: "Review HCI rubric & milestones",
      tag: "Reading",
      variant: "reading",
      action: "Start",
      active: false,
    },
    {
      id: "q-3",
      time: "14:30",
      title: "Send lab dataset summary",
      tag: "Quick",
      variant: "quick",
      action: "Start",
      active: false,
    },
  ],
  reminders: [
    {
      id: "r-1",
      label: "On-device gaze check",
      value: "Active",
      state: "active",
    },
    {
      id: "r-2",
      label: "Distracting tab pause",
      value: "5s",
      state: "idle",
    },
    {
      id: "r-3",
      label: "Rest interval",
      value: "5 min",
      state: "idle",
    },
  ],
  reminderSource: "Local policy",
};

function isValidNavKey(value: unknown): value is NavKey {
  return (
    value === "home" ||
    value === "todo" ||
    value === "timer" ||
    value === "insights" ||
    value === "settings"
  );
}

function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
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

function computeRemainingFromSnapshot(
  snap: Partial<TimerSnapshot>,
  fallbackSeconds: number,
): { rem: number; running: boolean; targetEndTime: number | null } {
  const running = Boolean(snap.timerRunning);
  const endAt =
    typeof snap.targetEndTime === "number" &&
    Number.isFinite(snap.targetEndTime)
      ? snap.targetEndTime
      : null;

  let rem =
    typeof snap.remainingSeconds === "number" &&
    Number.isFinite(snap.remainingSeconds)
      ? Math.max(0, Math.floor(snap.remainingSeconds))
      : fallbackSeconds;

  if (running && endAt) {
    rem = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  }

  const stillRunning = running && rem > 0;
  return {
    rem,
    running: stillRunning,
    targetEndTime: stillRunning ? endAt : null,
  };
}

function readInitialTasks(): TodoTaskItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.tasks);
    if (!raw) return INITIAL_TODO_TASKS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_TODO_TASKS;
}

function readInitialSettings(): AppSettingsState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        attentionCheck: Boolean(
          parsed.attentionCheck ?? DEFAULT_SETTINGS.attentionCheck,
        ),
        fiveSecondPause: Boolean(
          parsed.fiveSecondPause ??
          parsed.pauseOnDistractingSites ??
          DEFAULT_SETTINGS.fiveSecondPause,
        ),
        brownNoise: Boolean(parsed.brownNoise ?? DEFAULT_SETTINGS.brownNoise),
        nudgesAvoided: Number(
          parsed.nudgesAvoided ?? DEFAULT_SETTINGS.nudgesAvoided,
        ),
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

function readInitialSettingsData(): SettingsData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settingsData);
    if (!raw) return DEFAULT_SETTINGS_DATA;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        ...DEFAULT_SETTINGS_DATA,
        ...parsed,
        user: {
          ...DEFAULT_SETTINGS_DATA.user,
          ...(parsed.user && typeof parsed.user === "object"
            ? parsed.user
            : {}),
        },
        attentionCheck: {
          ...DEFAULT_SETTINGS_DATA.attentionCheck,
          ...(parsed.attentionCheck && typeof parsed.attentionCheck === "object"
            ? parsed.attentionCheck
            : {}),
        },
        distractingSites: {
          ...DEFAULT_SETTINGS_DATA.distractingSites,
          ...(parsed.distractingSites &&
          typeof parsed.distractingSites === "object"
            ? parsed.distractingSites
            : {}),
        },
        reminders: {
          ...DEFAULT_SETTINGS_DATA.reminders,
          ...(parsed.reminders && typeof parsed.reminders === "object"
            ? parsed.reminders
            : {}),
        },
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS_DATA;
}

function readInitialTimerSnapshot(
  fallbackTasks: TodoTaskItem[],
): TimerSnapshot {
  const fallbackTask =
    fallbackTasks.find((t) => !t.done) ?? fallbackTasks[0] ?? null;
  const fallbackSeconds =
    Math.max(1, Number(fallbackTask?.focusMinutes) || 25) * 60;

  const base: TimerSnapshot = {
    timerMode: "task",
    timerPhase: "focus",
    selectedTaskId: fallbackTask?.id ?? "",
    customMinutes: 25,
    customBreakMinutes: 5,
    remainingSeconds: fallbackSeconds,
    timerLocked: false,
    timerRunning: false,
    targetEndTime: null,
    updatedAt: 0,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.timer);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return base;

    const { rem, running, targetEndTime } = computeRemainingFromSnapshot(
      parsed,
      fallbackSeconds,
    );

    return {
      timerMode: parsed.timerMode === "free" ? "free" : "task",
      timerPhase: parsed.timerPhase === "break" ? "break" : "focus",
      selectedTaskId:
        typeof parsed.selectedTaskId === "string"
          ? parsed.selectedTaskId
          : base.selectedTaskId,
      customMinutes: Math.max(1, Number(parsed.customMinutes) || 25),
      customBreakMinutes: Math.max(1, Number(parsed.customBreakMinutes) || 5),
      remainingSeconds: rem,
      timerLocked: Boolean(parsed.timerLocked || running),
      timerRunning: running,
      targetEndTime,
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return base;
  }
}

function readInitialAiSamples(): AiAnalysisSample[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.aiSamples);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as AiAnalysisSample[];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function detectPopupViewport(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("full") === "1") return false;
  if (params.get("popup") === "1" || params.get("view") === "popup") {
    return true;
  }

  try {
    if (
      typeof chrome !== "undefined" &&
      chrome.extension &&
      typeof chrome.extension.getViews === "function"
    ) {
      const popupViews = chrome.extension.getViews({ type: "popup" });
      if (Array.isArray(popupViews) && popupViews.includes(window)) {
        return true;
      }
    }
  } catch {
    // ignore extension view check errors
  }

  const isExtensionProtocol =
    typeof window.location !== "undefined" &&
    window.location.protocol === "chrome-extension:";
  if (isExtensionProtocol) {
    return window.innerWidth <= 520;
  }

  return window.innerWidth > 0 && window.innerWidth <= 420;
}

function openFullTabView(hashView: "home" | "settings" | "timer") {
  if (typeof window === "undefined") return;
  const baseUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("index.html")
      : `${window.location.origin}${window.location.pathname}`;
  const targetUrl = `${baseUrl}?full=1#${hashView}`;

  if (typeof chrome !== "undefined" && chrome.tabs?.create) {
    // Reuse an open AnchorPoint tab so only one tab runs the camera.
    chrome.tabs.query({ url: `${baseUrl}*` }, (tabs) => {
      const existing = tabs.find((t) => !t.url?.includes("nudge=1"));
      const done = () => window.close();
      if (existing?.id != null) {
        chrome.tabs.update(existing.id, { active: true }, done);
      } else {
        chrome.tabs.create({ url: targetUrl }, done);
      }
    });
    return;
  }

  window.open(targetUrl, "_blank", "noopener,noreferrer");
}

function MainApp() {
  const instanceId = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `inst-${Math.random().toString(36).slice(2, 10)}`,
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastAppliedUpdatedAt = useRef<number>(0);
  const nudgeEngine = useRef(createNudgeEngineState());
  const activeNudgeRef = useRef<NudgePayload | null>(null);
  const nudgeWindowIdRef = useRef<number | null>(null);
  const nudgeSampleRef = useRef<(sample: AiAnalysisSample) => void>(() => {});
  const nudgeActionRef = useRef<
    (nudgeId: string, action: NudgeAction, host?: string) => void
  >(() => {});

  const [now, setNow] = useState<Date>(() => new Date());
  const [tasks, setTasks] = useState<TodoTaskItem[]>(readInitialTasks);
  const [aiSamples, setAiSamples] =
    useState<AiAnalysisSample[]>(readInitialAiSamples);
  const initialSnap = useMemo(
    () => readInitialTimerSnapshot(tasks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [settings, setSettings] =
    useState<AppSettingsState>(readInitialSettings);
  const [settingsData, setSettingsData] = useState<SettingsData>(
    readInitialSettingsData,
  );
  const [activeNav, setActiveNav] = useState<NavKey>(() => {
    const hash = window.location.hash.replace("#", "");
    return isValidNavKey(hash) ? hash : "home";
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [isPopupView, setIsPopupView] = useState<boolean>(() =>
    detectPopupViewport(),
  );

  const [timerMode, setTimerMode] = useState<TimerMode>(initialSnap.timerMode);
  const [timerPhase, setTimerPhase] = useState<SessionPhase>(
    initialSnap.timerPhase,
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    initialSnap.selectedTaskId,
  );
  const [customMinutes, setCustomMinutes] = useState<number>(
    initialSnap.customMinutes,
  );
  const [customBreakMinutes, setCustomBreakMinutes] = useState<number>(
    initialSnap.customBreakMinutes,
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(
    initialSnap.timerRunning,
  );
  const [timerLocked, setTimerLocked] = useState<boolean>(
    initialSnap.timerLocked,
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialSnap.remainingSeconds,
  );
  const [targetEndTime, setTargetEndTime] = useState<number | null>(
    initialSnap.targetEndTime,
  );
  const [statusNote, setStatusNote] = useState<string>("");
  const [todoFilter, setTodoFilter] = useState<TodoFilterCategory>("today");

  const distractingDomains = useMemo(() => {
    const sites = (settingsData.distractingSites as { sites?: string[] })
      ?.sites;
    if (Array.isArray(sites) && sites.length > 0) return sites;
    return [
      "youtube.com",
      "instagram.com",
      "tiktok.com",
      "x.com",
      "reddit.com",
    ];
  }, [settingsData.distractingSites]);

  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(
    null,
  );
  const [insightRange, setInsightRange] = useState<InsightRange>("week");
  const [authSession, setAuthSession] = useState<AuthSession | null>(
    readStoredSession,
  );
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [authReady, setAuthReady] = useState(() =>
    Boolean(readStoredSession()),
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [remoteInsights, setRemoteInsights] = useState<InsightsData | null>(
    null,
  );
  const pendingTelemetryRef = useRef<TelemetrySamplePayload[]>([]);
  const focusSessionIdRef = useRef<string>(`sess-${Date.now()}`);
  const flushingTelemetryRef = useRef(false);
  const isAuthenticated = Boolean(authSession?.access_token);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const insightRangeRef = useRef<InsightRange>(insightRange);
  insightRangeRef.current = insightRange;
  const activeTaskIdRef = useRef<string | null>(null);
  const tasksRef = useRef<TodoTaskItem[]>(tasks);
  tasksRef.current = tasks;
  const timerModeRef = useRef<TimerMode>(timerMode);
  timerModeRef.current = timerMode;

  const sensitivity = settingsData.attentionCheck.sensitivity;
  // Relaxed = butuh lebih lama & lebih parah; Sensitive = sebaliknya.
  const driftFactor =
    sensitivity === "relaxed" ? 1.5 : sensitivity === "sensitive" ? 0.5 : 1;
  const driftAfterSec = clampDriftAfterSec(
    clampDriftAfterSec(settingsData.reminders?.remindAfterSec) * driftFactor,
  );

  const attentionMonitor = useAttentionMonitor({
    detectionFps: 8,
    distractionBufferMs:
      sensitivity === "relaxed"
        ? 6000
        : sensitivity === "sensitive"
          ? 3000
          : 4000,
    drowsinessBufferMs: 3000,
    headPoseThreshold:
      sensitivity === "relaxed" ? 30 : sensitivity === "sensitive" ? 20 : 25,
    eyeAspectRatioThreshold: 0.2,
    notificationCooldownMs: Math.max(10000, driftAfterSec * 1000),
    maxBlinkDurationMs: 1000,
    enableAudio: settingsData.reminders.softChime,
    enableNotifications: settingsData.reminders.shortTextMessage,
    distractingDomains,
  });
  const attentionMonitorRef = useRef(attentionMonitor);
  attentionMonitorRef.current = attentionMonitor;
  const screenAnalyzerRef = useRef<LocalAttentionAnalyzer | null>(null);
  const wasLockedRef = useRef(false);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockAlerts);
    return () => window.removeEventListener("pointerdown", unlockAlerts);
  }, []);

  // Hydrate and subscribe to auth session changes across tabs/extension views
  useEffect(() => {
    let active = true;
    void loadStoredSessionAsync()
      .then((loaded) => {
        if (active && loaded) {
          setAuthSession(loaded);
        }
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    const unsubscribe = subscribeAuthSession((next) => {
      setAuthSession(next);
      if (!next) {
        setProfile(null);
        setRemoteInsights(null);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const refreshCloudInsights = useCallback(async (range: InsightRange) => {
    if (!isAuthenticatedRef.current) return;
    try {
      const next = await fetchInsightsApi(range);
      setRemoteInsights(next);
    } catch (err) {
      console.warn("[api] failed to load cloud insights:", err);
    }
  }, []);

  const flushTelemetry = useCallback(async () => {
    if (!isAuthenticatedRef.current || flushingTelemetryRef.current) return;
    if (pendingTelemetryRef.current.length === 0) return;

    const batch = pendingTelemetryRef.current.splice(0, 500);
    flushingTelemetryRef.current = true;
    try {
      const res = await postTelemetryBatch(batch);
      if (res.inserted > 0) {
        void refreshCloudInsights(insightRangeRef.current);
      }
    } catch (err) {
      // Re-queue failed batch (bounded to avoid unbounded memory growth)
      pendingTelemetryRef.current = [
        ...batch,
        ...pendingTelemetryRef.current,
      ].slice(-500);
      console.warn("[api] failed to sync telemetry batch:", err);
    } finally {
      flushingTelemetryRef.current = false;
    }
  }, [refreshCloudInsights]);

  const syncFromBackend = useCallback(async () => {
    if (!isAuthenticatedRef.current) return;
    setCloudSyncing(true);
    try {
      const [meRes, settingsRes, tasksRes] = await Promise.allSettled([
        fetchMe(),
        fetchSettingsApi(),
        fetchTasks(),
      ]);

      if (meRes.status === "fulfilled") {
        setProfile(meRes.value);
      }

      if (settingsRes.status === "fulfilled") {
        const remoteSettings = settingsRes.value;
        setSettingsData(remoteSettings);
        setSettings((prev) => ({
          ...prev,
          attentionCheck: remoteSettings.attentionCheck.useCamera,
          fiveSecondPause: remoteSettings.distractingSites.pauseBeforeOpening,
          pauseOnDistractingSites:
            remoteSettings.distractingSites.pauseBeforeOpening,
        }));
      }

      if (tasksRes.status === "fulfilled") {
        setTasks(tasksRes.value);
      }
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void syncFromBackend();
  }, [isAuthenticated, syncFromBackend]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshCloudInsights(insightRange);
  }, [isAuthenticated, insightRange, refreshCloudInsights]);

  // Flush pending telemetry when leaving focus phase or closing the tab
  useEffect(() => {
    if (!timerRunning || timerPhase !== "focus") {
      void flushTelemetry();
    } else {
      focusSessionIdRef.current = `sess-${Date.now()}`;
    }
  }, [timerRunning, timerPhase, flushTelemetry]);

  useEffect(() => {
    const onBeforeUnload = () => {
      void flushTelemetry();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      void flushTelemetry();
    };
  }, [flushTelemetry]);

  const resetTimerRef = useRef<() => void>(() => {});
  const handleSignOut = useCallback(() => {
    resetTimerRef.current();
    void flushTelemetry().finally(() => {
      void authLogout();
      setProfile(null);
      setRemoteInsights(null);
    });
  }, [flushTelemetry]);

  // Sinkronisasi siklus hidup AI Attention Monitor dengan Focus Timer
  useEffect(() => {
    attentionMonitorRef.current.setOnNotification((message, type, reason) => {
      showNotification(message, type, reason);
    });
  }, []);

  useEffect(() => {
    if (!timerLocked) {
      wasLockedRef.current = false;
      return;
    }
    if (!wasLockedRef.current) {
      wasLockedRef.current = true;
      attentionMonitorRef.current.resetCounters();
    }
  }, [timerLocked]);

  useEffect(() => {
    const monitor = attentionMonitorRef.current;
    if (
      isAuthenticated &&
      !isPopupView &&
      timerRunning &&
      timerPhase === "focus"
    ) {
      void monitor.startMonitoring({ useCamera: settings.attentionCheck });
      return () => {
        monitor.stopMonitoring();
      };
    }
    monitor.stopMonitoring();
    return undefined;
  }, [
    isAuthenticated,
    isPopupView,
    timerRunning,
    timerPhase,
    settings.attentionCheck,
  ]);

  // Sampler telemetri 5 detik (memakai metrik dari attentionMonitor + konteks tab, tanpa kamera ganda)
  useEffect(() => {
    if (
      !isAuthenticated ||
      isPopupView ||
      !timerRunning ||
      timerPhase !== "focus"
    )
      return;

    if (!screenAnalyzerRef.current) {
      screenAnalyzerRef.current = new LocalAttentionAnalyzer();
    }
    const analyzer = screenAnalyzerRef.current;
    const minFocusScore =
      sensitivity === "relaxed" ? 45 : sensitivity === "sensitive" ? 75 : 60;
    const pad2 = (n: number) => String(n).padStart(2, "0");

    const sampleTick = async () => {
      const ctx = await queryActiveTabContext(
        attentionMonitorRef.current.canInspectTabs,
      );
      const urlOrDomain = ctx.url;
      const isTabVisible = ctx.canInspect
        ? true
        : document.visibilityState === "visible";

      const screenRelevance = analyzer.evaluateScreenRelevance({
        urlOrDomain,
        isTabVisible,
        distractingDomains,
        canInspectTab: ctx.canInspect,
      });

      const metrics = attentionMonitorRef.current.getLiveMetrics();
      const cameraActive = metrics.cameraStatus === "active";
      let cameraGazeScore = 0;
      if (cameraActive && metrics.faceDetected) {
        const yawExcess = Math.max(
          0,
          Math.abs(metrics.headPose?.yaw ?? 0) - 18,
        );
        const pitchExcess = Math.max(
          0,
          Math.abs(metrics.headPose?.pitch ?? 0) - 18,
        );
        const yawPenalty = Math.min(100, yawExcess * 4);
        const pitchPenalty = Math.min(100, pitchExcess * 4);
        const drowsyPenalty =
          metrics.ear !== null && metrics.ear < 0.2 ? 60 : 0;
        cameraGazeScore = Math.max(
          0,
          Math.round(100 - Math.max(yawPenalty, pitchPenalty, drowsyPenalty)),
        );
      }

      // Pindah ke tab/aplikasi lain yang bukan distraksi (Docs, materi, aplikasi produktif)
      // tidak dihitung sebagai gangguan: abaikan sinyal kamera saat halaman tidak aktif.
      const pageInactive =
        document.hidden ||
        (typeof document.hasFocus === "function" && !document.hasFocus());
      const onNonDistractingElsewhere =
        pageInactive && screenRelevance > 20 && !metrics.isActiveTabDistracting;

      const { focusScore, state } = analyzer.fuseSignals({
        faceDetected: onNonDistractingElsewhere ? true : metrics.faceDetected,
        cameraGazeScore,
        screenRelevance,
        cameraEnabled: cameraActive && !onNonDistractingElsewhere,
        minFocusScore,
      });

      const ts = Date.now();
      const d = new Date(ts);
      const sample: AiAnalysisSample = {
        id: `${ts}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: ts,
        dateIso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
        dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        cameraGazeScore,
        screenRelevance,
        focusScore,
        state,
        durationSec: 5,
      };

      setAiSamples((prev) => [...prev.slice(-500), sample]);
      nudgeSampleRef.current(sample);

      if (isAuthenticatedRef.current) {
        const currentTaskId =
          timerModeRef.current === "task" && isUuid(activeTaskIdRef.current)
            ? activeTaskIdRef.current
            : null;
        pendingTelemetryRef.current.push({
          ...sample,
          session_id: focusSessionIdRef.current,
          task_id: currentTaskId,
          domain: metrics.isActiveTabDistracting
            ? metrics.activeTabDomain
            : null,
        });
        if (pendingTelemetryRef.current.length >= 6) {
          void flushTelemetry();
        }
      }
    };

    const id = window.setInterval(() => void sampleTick(), 5000);
    return () => window.clearInterval(id);
  }, [
    isAuthenticated,
    isPopupView,
    timerRunning,
    timerPhase,
    sensitivity,
    distractingDomains,
    flushTelemetry,
  ]);

  useEffect(() => {
    const clockId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(clockId);
  }, []);

  const activeUser = useMemo(() => {
    const name = settingsData.user?.name?.trim() || DEFAULT_USER.name;
    const initial =
      settingsData.user?.initial?.trim().toUpperCase().slice(0, 2) ||
      name[0]?.toUpperCase() ||
      DEFAULT_USER.initial;
    return { name, initial };
  }, [settingsData.user]);

  useEffect(() => {
    lastAppliedUpdatedAt.current = initialSnap.updatedAt;
  }, [initialSnap.updatedAt]);

  const activeTask = useMemo(() => {
    const selectable = tasks.filter((t) => !t.done);
    return (
      selectable.find((t) => t.id === selectedTaskId) ??
      tasks.find((t) => t.id === selectedTaskId) ??
      selectable[0] ??
      null
    );
  }, [tasks, selectedTaskId]);
  activeTaskIdRef.current = activeTask?.id ?? null;

  // Task yang tampil "terpilih" di Home. Tidak ada fallback ke task pertama,
  // jadi setelah sesi selesai timer kosong sampai user memilih task lagi.
  const homeSessionTask = useMemo(() => {
    if (timerMode !== "task") return null;
    if (timerRunning || timerLocked) return activeTask;
    return tasks.find((t) => t.id === selectedTaskId && !t.done) ?? null;
  }, [timerMode, timerRunning, timerLocked, activeTask, tasks, selectedTaskId]);

  const currentTaskAtNow = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const todayIso = `${y}-${m}-${d}`;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    return (
      tasks.find((task) => {
        if (task.done || task.date !== todayIso) return false;
        const startMin = parseHhMmToMinutes(task.startTime);
        if (startMin < 0) return false;
        const focusMin = Math.max(1, Number(task.focusMinutes) || 25);
        return nowMinutes >= startMin && nowMinutes < startMin + focusMin;
      }) ?? null
    );
  }, [tasks, now]);

  const popupTask = useMemo(() => {
    if (timerRunning || timerLocked) {
      return timerMode === "task" ? activeTask : null;
    }
    return currentTaskAtNow;
  }, [timerRunning, timerLocked, timerMode, activeTask, currentTaskAtNow]);

  const popupNoTaskLabel = useMemo(() => {
    if ((timerRunning || timerLocked) && timerMode === "free") {
      return "Free Focus Session";
    }
    return "No Task";
  }, [timerRunning, timerLocked, timerMode]);

  const popupRemainingSeconds = useMemo(() => {
    if (popupTask) {
      if (
        activeTask &&
        popupTask.id === activeTask.id &&
        timerMode === "task"
      ) {
        return remainingSeconds;
      }
      const mins =
        timerPhase === "break"
          ? Math.max(1, Number(popupTask.breakMinutes) || 5)
          : Math.max(1, Number(popupTask.focusMinutes) || 25);
      return mins * 60;
    }
    if ((timerRunning || timerLocked) && timerMode === "free") {
      return remainingSeconds;
    }
    return 0;
  }, [
    popupTask,
    activeTask,
    timerMode,
    remainingSeconds,
    timerPhase,
    timerRunning,
    timerLocked,
  ]);

  const activeMinutes = useMemo(() => {
    if (timerPhase === "break") {
      return timerMode === "task"
        ? Math.max(1, Number(activeTask?.breakMinutes) || 5)
        : Math.max(1, Number(customBreakMinutes) || 5);
    }
    return timerMode === "task"
      ? Math.max(1, Number(activeTask?.focusMinutes) || 25)
      : Math.max(1, Number(customMinutes) || 25);
  }, [timerPhase, timerMode, activeTask, customMinutes, customBreakMinutes]);

  const broadcastTimerAction = useCallback(
    (nextSnap: Omit<TimerSnapshot, "updatedAt" | "senderId">) => {
      const payload: TimerSnapshot = {
        ...nextSnap,
        updatedAt: Date.now(),
        senderId: instanceId.current,
      };
      lastAppliedUpdatedAt.current = payload.updatedAt;

      try {
        window.localStorage.setItem(
          STORAGE_KEYS.timer,
          JSON.stringify(payload),
        );
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
          chrome.storage.local.set({ [STORAGE_KEYS.timer]: payload });
        } else {
          window.postMessage(
            {
              source: "anchorpoint-app",
              type: "SYNC_STORAGE",
              storagePatch: { [STORAGE_KEYS.timer]: payload },
            },
            window.location.origin,
          );
        }
        channelRef.current?.postMessage({
          type: "timer",
          senderId: instanceId.current,
          payload,
        });
      } catch {
        // ignore storage/channel errors
      }
    },
    [],
  );

  const handleNavigate = useCallback((nextNav: NavKey) => {
    setActiveNav(nextNav);
    if (typeof window !== "undefined") {
      window.location.hash = `#${nextNav}`;
    }
    try {
      channelRef.current?.postMessage({
        type: "nav",
        senderId: instanceId.current,
        payload: nextNav,
      });
    } catch {
      // ignore channel errors
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [STORAGE_KEYS.tasks]: tasks });
      } else {
        window.postMessage(
          {
            source: "anchorpoint-app",
            type: "SYNC_STORAGE",
            storagePatch: { [STORAGE_KEYS.tasks]: tasks },
          },
          window.location.origin,
        );
      }
      channelRef.current?.postMessage({
        type: "tasks",
        senderId: instanceId.current,
        payload: tasks,
      });
    } catch {
      // ignore storage errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.aiSamples,
        JSON.stringify(aiSamples),
      );
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [STORAGE_KEYS.aiSamples]: aiSamples });
      }
      channelRef.current?.postMessage({
        type: "aiSamples",
        senderId: instanceId.current,
        payload: aiSamples,
      });
    } catch {
      // ignore storage errors
    }
  }, [aiSamples]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.settings,
        JSON.stringify(settings),
      );
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings });
      }
      channelRef.current?.postMessage({
        type: "settings",
        senderId: instanceId.current,
        payload: settings,
      });
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.settingsData,
        JSON.stringify(settingsData),
      );
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({
          [STORAGE_KEYS.settingsData]: settingsData,
        });
      } else {
        window.postMessage(
          {
            source: "anchorpoint-app",
            type: "SYNC_STORAGE",
            storagePatch: { [STORAGE_KEYS.settingsData]: settingsData },
          },
          window.location.origin,
        );
      }
      channelRef.current?.postMessage({
        type: "settingsData",
        senderId: instanceId.current,
        payload: settingsData,
      });
    } catch {
      // ignore storage errors
    }
  }, [settingsData]);

  const selectedTaskIdRef = useRef(selectedTaskId);
  selectedTaskIdRef.current = selectedTaskId;
  const customMinutesRef = useRef(customMinutes);
  customMinutesRef.current = customMinutes;
  const customBreakMinutesRef = useRef(customBreakMinutes);
  customBreakMinutesRef.current = customBreakMinutes;
  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  const applyExternalTimerSnapshot = useCallback((rawSnap: unknown) => {
    if (!rawSnap || typeof rawSnap !== "object") return;
    const snap = rawSnap as Partial<TimerSnapshot>;
    if (snap.senderId && snap.senderId === instanceId.current) return;

    const incomingTs =
      typeof snap.updatedAt === "number" ? snap.updatedAt : Date.now();
    // Hanya snapshot yang benar-benar lebih baru. Snapshot lama dengan
    // timestamp sama (sisa sesi sebelumnya) tidak boleh menimpa state sekarang.
    if (incomingTs <= lastAppliedUpdatedAt.current) return;
    lastAppliedUpdatedAt.current = incomingTs;

    const nextMode = snap.timerMode === "free" ? "free" : "task";
    const nextPhase = snap.timerPhase === "break" ? "break" : "focus";
    const nextTaskId =
      typeof snap.selectedTaskId === "string"
        ? snap.selectedTaskId
        : selectedTaskIdRef.current;
    const nextCustomMin =
      typeof snap.customMinutes === "number"
        ? Math.max(1, snap.customMinutes)
        : customMinutesRef.current;
    const nextBreakMin =
      typeof snap.customBreakMinutes === "number"
        ? Math.max(1, snap.customBreakMinutes)
        : customBreakMinutesRef.current;

    const {
      rem,
      running,
      targetEndTime: nextEnd,
    } = computeRemainingFromSnapshot(snap, remainingSecondsRef.current);

    setTimerMode(nextMode);
    setTimerPhase(nextPhase);
    setSelectedTaskId(nextTaskId);
    setCustomMinutes(nextCustomMin);
    setCustomBreakMinutes(nextBreakMin);
    setRemainingSeconds(rem);
    setTargetEndTime(nextEnd);
    setTimerRunning(running);
    setTimerLocked(Boolean(snap.timerLocked || running));
  }, []);

  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel(CHANNEL_NAME);
        channelRef.current = bc;
        bc.onmessage = (event: MessageEvent) => {
          const msg = event.data;
          if (!msg || typeof msg !== "object") return;
          if (msg.senderId === instanceId.current) return;

          if (msg.type === "timer") {
            applyExternalTimerSnapshot(msg.payload);
          } else if (msg.type === "tasks" && Array.isArray(msg.payload)) {
            setTasks(msg.payload as TodoTaskItem[]);
          } else if (msg.type === "aiSamples" && Array.isArray(msg.payload)) {
            setAiSamples(msg.payload as AiAnalysisSample[]);
          } else if (
            msg.type === "settings" &&
            msg.payload &&
            typeof msg.payload === "object"
          ) {
            setSettings((prev) => ({
              ...prev,
              ...(msg.payload as Partial<AppSettingsState>),
            }));
          } else if (
            msg.type === "settingsData" &&
            msg.payload &&
            typeof msg.payload === "object"
          ) {
            setSettingsData((prev) => ({
              ...prev,
              ...(msg.payload as Partial<SettingsData>),
            }));
          } else if (msg.type === "nav" && isValidNavKey(msg.payload)) {
            setActiveNav(msg.payload);
          }
        };
      }
    } catch {
      // ignore BroadcastChannel errors
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.tasks && e.newValue) {
        try {
          const nextTasks = JSON.parse(e.newValue);
          if (Array.isArray(nextTasks)) setTasks(nextTasks as TodoTaskItem[]);
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.aiSamples && e.newValue) {
        try {
          const nextSamples = JSON.parse(e.newValue);
          if (Array.isArray(nextSamples)) {
            setAiSamples(nextSamples as AiAnalysisSample[]);
          }
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.settings && e.newValue) {
        try {
          const nextSettings = JSON.parse(e.newValue);
          if (nextSettings && typeof nextSettings === "object") {
            setSettings((prev) => ({
              ...prev,
              ...(nextSettings as Partial<AppSettingsState>),
            }));
          }
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.settingsData && e.newValue) {
        try {
          const nextSettingsData = JSON.parse(e.newValue);
          if (nextSettingsData && typeof nextSettingsData === "object") {
            setSettingsData((prev) => ({
              ...prev,
              ...(nextSettingsData as Partial<SettingsData>),
            }));
          }
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.timer && e.newValue) {
        try {
          applyExternalTimerSnapshot(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
      if (e.key === AUTH_SESSION_STORAGE_KEY) {
        try {
          const nextSession = e.newValue
            ? (JSON.parse(e.newValue) as AuthSession)
            : null;
          syncInMemorySession(nextSession);
        } catch {
          // ignore
        }
      }
    };

    const onChromeStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") return;
      const taskChange = changes[STORAGE_KEYS.tasks]?.newValue;
      if (Array.isArray(taskChange)) {
        setTasks(taskChange as TodoTaskItem[]);
      }
      const sampleChange = changes[STORAGE_KEYS.aiSamples]?.newValue;
      if (Array.isArray(sampleChange)) {
        setAiSamples(sampleChange as AiAnalysisSample[]);
      }
      const settingsChange = changes[STORAGE_KEYS.settings]?.newValue;
      if (settingsChange && typeof settingsChange === "object") {
        setSettings((prev) => ({
          ...prev,
          ...(settingsChange as Partial<AppSettingsState>),
        }));
      }
      const settingsDataChange = changes[STORAGE_KEYS.settingsData]?.newValue;
      if (settingsDataChange && typeof settingsDataChange === "object") {
        setSettingsData((prev) => ({
          ...prev,
          ...(settingsDataChange as Partial<SettingsData>),
        }));
      }
      const timerChange = changes[STORAGE_KEYS.timer]?.newValue;
      if (timerChange !== undefined) {
        applyExternalTimerSnapshot(timerChange);
      }
      // Actions clicked inside a nudge / site-pause overlay on another tab
      const nudgeAction = changes[NUDGE_KEYS.action]?.newValue as
        | NudgeActionMessage
        | undefined;
      if (nudgeAction && typeof nudgeAction.action === "string") {
        nudgeActionRef.current(
          nudgeAction.nudgeId,
          nudgeAction.action,
          nudgeAction.host,
        );
      }
      if (changes[AUTH_SESSION_STORAGE_KEY]) {
        const nextAuth = changes[AUTH_SESSION_STORAGE_KEY].newValue as
          | AuthSession
          | undefined;
        syncInMemorySession(nextAuth ?? null, { syncLocalStorage: true });
      }
    };

    const onHashChange = () => {
      const hash = window.location.hash.replace("#", "");
      if (isValidNavKey(hash)) {
        setActiveNav(hash);
      }
    };

    const onResize = () => {
      setIsPopupView(detectPopupViewport());
    };

    const onBridgeNudgeAction = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data as
        | { source?: string; type?: string; payload?: NudgeActionMessage }
        | undefined;
      if (
        data?.source === "anchorpoint-ext" &&
        data.type === "NUDGE_ACTION" &&
        data.payload &&
        typeof data.payload.action === "string"
      ) {
        nudgeActionRef.current(
          data.payload.nudgeId,
          data.payload.action,
          data.payload.host,
        );
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("resize", onResize);
    window.addEventListener("message", onBridgeNudgeAction);

    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(
        [
          STORAGE_KEYS.tasks,
          STORAGE_KEYS.aiSamples,
          STORAGE_KEYS.settings,
          STORAGE_KEYS.settingsData,
          STORAGE_KEYS.timer,
        ],
        (items: Record<string, unknown>) => {
          if (chrome.runtime?.lastError || !items) return;

          const nextTasks = items[STORAGE_KEYS.tasks];
          if (Array.isArray(nextTasks)) {
            setTasks(nextTasks as TodoTaskItem[]);
          }

          const nextSamples = items[STORAGE_KEYS.aiSamples];
          if (Array.isArray(nextSamples)) {
            setAiSamples(nextSamples as AiAnalysisSample[]);
          }

          const nextSettings = items[STORAGE_KEYS.settings];
          if (nextSettings && typeof nextSettings === "object") {
            setSettings((prev) => ({
              ...prev,
              ...(nextSettings as Partial<AppSettingsState>),
            }));
          }

          const nextSettingsData = items[STORAGE_KEYS.settingsData];
          if (nextSettingsData && typeof nextSettingsData === "object") {
            setSettingsData((prev) => ({
              ...prev,
              ...(nextSettingsData as Partial<SettingsData>),
            }));
          }

          if (items[STORAGE_KEYS.timer] !== undefined) {
            applyExternalTimerSnapshot(items[STORAGE_KEYS.timer]);
          }
        },
      );
    }

    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(onChromeStorageChanged);
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("message", onBridgeNudgeAction);
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onChromeStorageChanged);
      }
      if (bc) {
        bc.close();
        channelRef.current = null;
      }
    };
  }, [applyExternalTimerSnapshot]);

  const handleCompleteSessionRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!timerRunning || !targetEndTime) return;

    const tick = () => {
      const left = Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        handleCompleteSessionRef.current();
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 250);
    return () => window.clearInterval(intervalId);
  }, [timerRunning, targetEndTime]);

  const handleSelectTask = useCallback(
    (taskId: string) => {
      if (timerRunning || timerLocked) return;
      const target = tasks.find((t) => t.id === taskId);
      const mins = Math.max(1, Number(target?.focusMinutes) || 25);
      const secs = mins * 60;

      setSelectedTaskId(taskId);
      setTimerMode("task");
      setTimerPhase("focus");
      setRemainingSeconds(secs);
      setTargetEndTime(null);
      setStatusNote("");

      broadcastTimerAction({
        timerMode: "task",
        timerPhase: "focus",
        selectedTaskId: taskId,
        customMinutes,
        customBreakMinutes,
        remainingSeconds: secs,
        timerLocked: false,
        timerRunning: false,
        targetEndTime: null,
      });
    },
    [
      tasks,
      timerRunning,
      timerLocked,
      customMinutes,
      customBreakMinutes,
      broadcastTimerAction,
    ],
  );

  const handleStartTaskSession = useCallback(
    (task: TodoTaskItem) => {
      if (timerRunning || timerLocked || task.done) return;
      const mins = Math.max(1, Number(task.focusMinutes) || 25);
      const secs = mins * 60;
      const endAt = Date.now() + secs * 1000;

      setSelectedTaskId(task.id);
      setTimerMode("task");
      setTimerPhase("focus");
      setRemainingSeconds(secs);
      setTargetEndTime(endAt);
      setTimerRunning(true);
      setTimerLocked(true);
      setStatusNote(`Focus started: ${task.title}`);
      handleNavigate("home");

      broadcastTimerAction({
        timerMode: "task",
        timerPhase: "focus",
        selectedTaskId: task.id,
        customMinutes,
        customBreakMinutes,
        remainingSeconds: secs,
        timerLocked: true,
        timerRunning: true,
        targetEndTime: endAt,
      });
    },
    [
      timerRunning,
      timerLocked,
      customMinutes,
      customBreakMinutes,
      broadcastTimerAction,
      handleNavigate,
    ],
  );

  const handleDashboardStartFocus = useCallback(
    (taskId?: string | null) => {
      if (timerRunning || timerLocked) {
        return;
      }

      if (taskId) {
        const matched = tasks.find((t) => t.id === taskId);
        if (matched) {
          const secs = Math.max(1, Number(matched.focusMinutes) || 25) * 60;
          const endAt = Date.now() + secs * 1000;

          setSelectedTaskId(matched.id);
          setTimerMode("task");
          setTimerPhase("focus");
          setRemainingSeconds(secs);
          setTargetEndTime(endAt);
          setTimerRunning(true);
          setTimerLocked(true);
          setStatusNote(`Focus started: ${matched.title}`);

          broadcastTimerAction({
            timerMode: "task",
            timerPhase: "focus",
            selectedTaskId: matched.id,
            customMinutes,
            customBreakMinutes,
            remainingSeconds: secs,
            timerLocked: true,
            timerRunning: true,
            targetEndTime: endAt,
          });
          return;
        }
      }

      const secs = Math.max(1, Number(customMinutes) || 25) * 60;
      const endAt = Date.now() + secs * 1000;
      const fallbackId = activeTask?.id ?? selectedTaskId;

      setTimerMode("free");
      setTimerPhase("focus");
      setRemainingSeconds(secs);
      setTargetEndTime(endAt);
      setTimerRunning(true);
      setTimerLocked(true);
      setStatusNote("Free focus session started.");

      broadcastTimerAction({
        timerMode: "free",
        timerPhase: "focus",
        selectedTaskId: fallbackId,
        customMinutes,
        customBreakMinutes,
        remainingSeconds: secs,
        timerLocked: true,
        timerRunning: true,
        targetEndTime: endAt,
      });
    },
    [
      timerRunning,
      timerLocked,
      tasks,
      customMinutes,
      customBreakMinutes,
      activeTask,
      selectedTaskId,
      broadcastTimerAction,
    ],
  );

  const handleToggleRunning = useCallback(() => {
    const targetTask = popupTask ?? activeTask;
    const taskId = targetTask?.id ?? selectedTaskId;

    if (timerRunning) {
      const left = targetEndTime
        ? Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000))
        : remainingSeconds;

      setRemainingSeconds(left);
      setTargetEndTime(null);
      setTimerRunning(false);

      broadcastTimerAction({
        timerMode,
        timerPhase,
        selectedTaskId: taskId,
        customMinutes,
        customBreakMinutes,
        remainingSeconds: left,
        timerLocked: true,
        timerRunning: false,
        targetEndTime: null,
      });
      return;
    }

    const modeForStart: TimerMode = popupTask ? "task" : timerMode;
    const minsForStart =
      timerPhase === "break"
        ? modeForStart === "task"
          ? Math.max(1, Number(targetTask?.breakMinutes) || 5)
          : Math.max(1, Number(customBreakMinutes) || 5)
        : modeForStart === "task"
          ? Math.max(1, Number(targetTask?.focusMinutes) || 25)
          : Math.max(1, Number(customMinutes) || 25);

    const baseSecs =
      remainingSeconds > 0 ? remainingSeconds : minsForStart * 60;
    const endAt = Date.now() + baseSecs * 1000;

    if (targetTask) {
      setSelectedTaskId(targetTask.id);
    }
    setTimerMode(modeForStart);
    setRemainingSeconds(baseSecs);
    setTargetEndTime(endAt);
    setTimerRunning(true);
    setTimerLocked(true);

    broadcastTimerAction({
      timerMode: modeForStart,
      timerPhase,
      selectedTaskId: taskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: baseSecs,
      timerLocked: true,
      timerRunning: true,
      targetEndTime: endAt,
    });
  }, [
    popupTask,
    activeTask,
    selectedTaskId,
    timerRunning,
    targetEndTime,
    remainingSeconds,
    timerMode,
    timerPhase,
    customMinutes,
    customBreakMinutes,
    broadcastTimerAction,
  ]);

  const handleTakeBreak = useCallback(() => {
    const targetTask = popupTask ?? activeTask;
    const modeForBreak: TimerMode = popupTask ? "task" : timerMode;
    const breakMins =
      modeForBreak === "task"
        ? Math.max(1, Number(targetTask?.breakMinutes) || 5)
        : Math.max(1, Number(customBreakMinutes) || 5);
    const secs = breakMins * 60;
    const endAt = Date.now() + secs * 1000;
    const taskId = targetTask?.id ?? selectedTaskId;

    if (targetTask) {
      setSelectedTaskId(targetTask.id);
    }
    setTimerMode(modeForBreak);
    setTimerPhase("break");
    setRemainingSeconds(secs);
    setTargetEndTime(endAt);
    setTimerRunning(true);
    setTimerLocked(true);
    setStatusNote(`Break started (${breakMins}m).`);

    broadcastTimerAction({
      timerMode: modeForBreak,
      timerPhase: "break",
      selectedTaskId: taskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: secs,
      timerLocked: true,
      timerRunning: true,
      targetEndTime: endAt,
    });
  }, [
    popupTask,
    activeTask,
    timerMode,
    customBreakMinutes,
    selectedTaskId,
    customMinutes,
    broadcastTimerAction,
  ]);

  const handleResetTimer = useCallback(() => {
    const focusMins =
      timerMode === "task"
        ? Math.max(1, Number(activeTask?.focusMinutes) || 25)
        : Math.max(1, Number(customMinutes) || 25);
    const secs = focusMins * 60;
    const taskId = activeTask?.id ?? selectedTaskId;

    setTimerRunning(false);
    setTimerLocked(false);
    setTargetEndTime(null);
    setTimerPhase("focus");
    setRemainingSeconds(secs);
    setStatusNote("Timer reset.");
    attentionMonitorRef.current.stopMonitoring();
    attentionMonitorRef.current.resetCounters();

    broadcastTimerAction({
      timerMode,
      timerPhase: "focus",
      selectedTaskId: taskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: secs,
      timerLocked: false,
      timerRunning: false,
      targetEndTime: null,
    });
  }, [
    timerMode,
    activeTask,
    selectedTaskId,
    customMinutes,
    customBreakMinutes,
    broadcastTimerAction,
  ]);

  resetTimerRef.current = handleResetTimer;

  const handleCompleteSession = useCallback(() => {
    const taskId = activeTask?.id ?? selectedTaskId;
    const focusMins =
      timerMode === "task"
        ? Math.max(1, Number(activeTask?.focusMinutes) || 25)
        : Math.max(1, Number(customMinutes) || 25);
    const nextSecs = focusMins * 60;

    if (timerPhase === "focus") {
      if (!isPopupView) {
        setSessionSummary(attentionMonitorRef.current.getSessionSummary());
      }
      const elapsedSec = Math.max(60, nextSecs - Math.max(0, remainingSeconds));
      const ts = Date.now();
      const d = new Date(ts);
      const pad2 = (n: number) => String(n).padStart(2, "0");
      const completionSample: AiAnalysisSample = {
        id: `complete-${ts}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: ts,
        dateIso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
        dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        cameraGazeScore: 90,
        screenRelevance: 90,
        focusScore: 90,
        state: "focused",
        durationSec: elapsedSec,
      };
      setAiSamples((prev) => [...prev.slice(-500), completionSample]);
    }
    attentionMonitorRef.current.stopMonitoring();
    attentionMonitorRef.current.resetCounters();

    setTimerRunning(false);
    setTimerLocked(false);
    setTargetEndTime(null);
    setTimerPhase("focus");
    setRemainingSeconds(nextSecs);

    let nextSelectedTaskId = taskId;
    let resultSecs = nextSecs;
    if (timerPhase === "break") {
      setStatusNote("Break over. Ready to focus again.");
    } else if (timerMode === "task" && activeTask) {
      setTasks((prev) =>
        prev.map((t) => (t.id === activeTask.id ? { ...t, done: true } : t)),
      );
      if (isAuthenticatedRef.current && isUuid(activeTask.id)) {
        void patchTaskApi(activeTask.id, { done: true }).catch((err) => {
          console.warn("[api] failed to mark completed task:", err);
        });
      }
      // Task selesai: timer kosong (--:--) sampai user memilih task berikutnya.
      setSelectedTaskId("");
      nextSelectedTaskId = "";
      setRemainingSeconds(0);
      resultSecs = 0;
      setStatusNote(`Task "${activeTask.title}" completed!`);
    } else {
      setStatusNote("Focus session complete.");
    }
    void flushTelemetry();

    broadcastTimerAction({
      timerMode,
      timerPhase: "focus",
      selectedTaskId: nextSelectedTaskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: resultSecs,
      timerLocked: false,
      timerRunning: false,
      targetEndTime: null,
    });
  }, [
    timerPhase,
    timerMode,
    activeTask,
    selectedTaskId,
    customMinutes,
    customBreakMinutes,
    remainingSeconds,
    isPopupView,
    broadcastTimerAction,
    flushTelemetry,
  ]);
  handleCompleteSessionRef.current = handleCompleteSession;

  // ---------------------------------------------------------------- nudges
  const closeNudgeWindow = useCallback(() => {
    const id = nudgeWindowIdRef.current;
    nudgeWindowIdRef.current = null;
    if (id == null) return;
    try {
      chrome.windows.remove(id, () => void chrome.runtime.lastError);
    } catch {
      // window already gone
    }
  }, []);

  const openNudgeWindow = useCallback((payload: NudgePayload) => {
    const size =
      payload.level === 1
        ? { w: 540, h: 180 }
        : payload.level === 2
          ? { w: 470, h: 300 }
          : { w: 540, h: 460 };
    const sc = window.screen as Screen & {
      availLeft?: number;
      availTop?: number;
    };
    const left =
      payload.level === 3
        ? Math.round((sc.availLeft ?? 0) + (sc.availWidth - size.w) / 2)
        : Math.round((sc.availLeft ?? 0) + sc.availWidth - size.w - 24);
    const top =
      payload.level === 3
        ? Math.round((sc.availTop ?? 0) + (sc.availHeight - size.h) / 3)
        : (sc.availTop ?? 0) + 24;

    chrome.windows.create(
      {
        url: chrome.runtime.getURL("index.html?nudge=1"),
        type: "popup",
        width: size.w,
        height: size.h,
        left,
        top,
        focused: true,
      },
      (win) => {
        void chrome.runtime.lastError;
        if (win?.id != null) nudgeWindowIdRef.current = win.id;
      },
    );
  }, []);

  const publishNudge = useCallback(
    (payload: NudgePayload | null) => {
      activeNudgeRef.current = payload;
      if (payload) {
        if (settingsData.reminders.softChime) playChime(payload.level);
        if (payload.kind === "camera") {
          showBrowserNotification(payload.title, payload.body);
        }
      }

      // Extension: a small always-on-top popup window, whatever tab you're on.
      if (
        typeof chrome !== "undefined" &&
        typeof chrome.windows?.create === "function" &&
        chrome.storage?.local
      ) {
        closeNudgeWindow();
        try {
          chrome.storage.local.set({ [NUDGE_KEYS.nudge]: payload }, () => {
            if (payload) openNudgeWindow(payload);
          });
        } catch {
          // ignore storage errors
        }
        return;
      }

      // Plain web dev server: in-page overlay (only visible on this tab).
      if (
        payload &&
        document.visibilityState === "visible" &&
        !detectPopupViewport()
      ) {
        showNudge(payload, (action) =>
          nudgeActionRef.current(payload.id, action),
        );
      } else {
        hideNudge();
      }
    },
    [closeNudgeWindow, openNudgeWindow, settingsData.reminders.softChime],
  );

  const pauseTimerForNudge = (left: number) => {
    setRemainingSeconds(left);
    setTargetEndTime(null);
    setTimerRunning(false);
    broadcastTimerAction({
      timerMode,
      timerPhase,
      selectedTaskId: activeTask?.id ?? selectedTaskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: left,
      timerLocked: true,
      timerRunning: false,
      targetEndTime: null,
    });
  };

  const triggerActiveTabFullscreenPause =
    useCallback(async (): Promise<boolean> => {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        return new Promise<boolean>((resolve) => {
          try {
            chrome.runtime.sendMessage(
              {
                type: "ANCHORPOINT_SHOW_FULLSCREEN_WARNING",
                title: "AnchorPoint · Focus Drifted",
                message: "Return to your focus session.",
                taskTitle:
                  timerModeRef.current === "task"
                    ? activeTask?.title
                    : undefined,
              },
              (res?: { shownFullscreen?: boolean }) => {
                if (chrome.runtime.lastError) {
                  resolve(false);
                  return;
                }
                resolve(Boolean(res?.shownFullscreen));
              },
            );
          } catch {
            resolve(false);
          }
        });
      }

      if (attentionMonitorRef.current.canInspectTabs) {
        window.postMessage(
          {
            source: "anchorpoint-app",
            type: "SHOW_FULLSCREEN_WARNING",
            title: "AnchorPoint · Focus Drifted",
            message: "Return to your focus session.",
          },
          window.location.origin,
        );
        return true;
      }

      return false;
    }, [activeTask?.title]);

  nudgeSampleRef.current = (sample: AiAnalysisSample) => {
    if (!timerRunning || timerPhase !== "focus") return;

    const liveRemaining = targetEndTime
      ? Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000))
      : remainingSeconds;
    if (liveRemaining <= 0) return;

    const { state, nudge } = evaluateNudge(nudgeEngine.current, sample, {
      taskTitle: timerMode === "task" ? activeTask?.title : undefined,
      remainingSeconds: liveRemaining,
      driftAfterSec,
    });
    nudgeEngine.current = state;

    if (!nudge) {
      // Back on track → quietly dismiss a soft / gentle nudge still on screen.
      const shown = activeNudgeRef.current;
      if (
        sample.state === "focused" &&
        shown &&
        !shown.kind &&
        shown.level < 3
      ) {
        publishNudge(null);
      }
      return;
    }

    if (nudge.level === 3) {
      pauseTimerForNudge(liveRemaining);
      publishNudge(nudge);
      return;
    }

    if (sample.state === "distracted") {
      void triggerActiveTabFullscreenPause().then((shownFullscreen) => {
        if (!shownFullscreen) {
          publishNudge(nudge);
        }
      });
      return;
    }

    publishNudge(nudge);
  };

  nudgeActionRef.current = (
    nudgeId: string,
    action: NudgeAction,
    host?: string,
  ) => {
    if (action === "continued") {
      // Opened a distracting site anyway → counts as a drift and starts cooldown cleanly.
      attentionMonitorRef.current.acknowledgeTabContinue();
      if (!timerRunning || timerPhase !== "focus") return;
      const liveRemaining = targetEndTime
        ? Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000))
        : remainingSeconds;
      if (liveRemaining <= 0) return;

      const { state, nudge } = evaluateSiteDrift(
        nudgeEngine.current,
        host || "that site",
        {
          taskTitle: timerMode === "task" ? activeTask?.title : undefined,
          remainingSeconds: liveRemaining,
          driftAfterSec,
        },
      );
      nudgeEngine.current = state;
      if (nudge?.level === 3) {
        pauseTimerForNudge(liveRemaining);
        publishNudge(nudge);
      }
      return;
    }

    if (action === "avoided") {
      setSettings((prev) => ({
        ...prev,
        nudgesAvoided: (Number(prev.nudgesAvoided) || 0) + 1,
      }));
      return;
    }

    const shown = activeNudgeRef.current;
    if (shown && nudgeId && shown.id !== nudgeId) return; // stale click

    const now = Date.now();
    switch (action) {
      case "studying":
        nudgeEngine.current = forgiveLastDrift(
          snoozeEngine(nudgeEngine.current, 10 * 60_000, now),
        );
        break;
      case "snooze":
        nudgeEngine.current = snoozeEngine(
          nudgeEngine.current,
          5 * 60_000,
          now,
        );
        break;
      case "break":
        handleTakeBreak();
        break;
      case "resume":
        if (!timerRunning) handleToggleRunning();
        break;
      case "end":
        handleResetTimer();
        break;
      default:
        break;
    }
    publishNudge(null);
  };

  // Suggest a rest after 50 minutes of focus without a break.
  const focusedSecRef = useRef(0);
  const lastFocusAtRef = useRef(0);
  const restTickRef = useRef<() => void>(() => {});
  restTickRef.current = () => {
    const now = Date.now();
    // 10+ minutes away from focusing already counts as a rest.
    if (now - lastFocusAtRef.current > 10 * 60_000) focusedSecRef.current = 0;
    lastFocusAtRef.current = now;
    focusedSecRef.current += 1;
    const restAfterMin = settingsData.restAfterMinutes || 50;
    if (focusedSecRef.current < restAfterMin * 60) return;
    focusedSecRef.current = 0;
    if (!settingsData.suggestRestAfterLongSessions) return;
    publishNudge({
      id: `rest-${now}`,
      kind: "rest",
      level: 2,
      title: "Time for a short rest?",
      body: `You've focused for ${restAfterMin} minutes without a break.`,
      remainingLabel: "",
      driftCount: 0,
      maxDrifts: 3,
      createdAt: now,
    });
  };

  useEffect(() => {
    if (timerPhase === "break") focusedSecRef.current = 0;
    if (isPopupView || !timerRunning || timerPhase !== "focus") {
      return;
    }
    const id = window.setInterval(() => restTickRef.current(), 1000);
    return () => window.clearInterval(id);
  }, [isPopupView, timerRunning, timerPhase]);

  // Not running / not in a focus phase → forget the current streak.
  useEffect(() => {
    if (!timerRunning || timerPhase !== "focus") {
      nudgeEngine.current = { ...nudgeEngine.current, streak: 0 };
    }
  }, [timerRunning, timerPhase]);

  // Session ended / reset → clear everything.
  useEffect(() => {
    if (!timerLocked) {
      nudgeEngine.current = createNudgeEngineState();
      if (activeNudgeRef.current) publishNudge(null);
    }
  }, [timerLocked, publishNudge]);

  const handleTogglePopupSetting = useCallback(
    (
      key: "attentionCheck" | "fiveSecondPause" | "brownNoise",
      nextValue: boolean,
    ) => {
      setSettings((prev) => ({
        ...prev,
        [key]: nextValue,
        ...(key === "fiveSecondPause"
          ? { pauseOnDistractingSites: nextValue }
          : {}),
      }));

      if (key === "attentionCheck") {
        setSettingsData((prev) => ({
          ...prev,
          attentionCheck: { ...prev.attentionCheck, useCamera: nextValue },
        }));
        if (isAuthenticatedRef.current) {
          void patchSettingsApi({
            attentionCheck: { useCamera: nextValue },
          }).catch((err) => {
            console.warn("[api] failed to sync attentionCheck setting:", err);
          });
        }
      } else if (key === "fiveSecondPause") {
        setSettingsData((prev) => ({
          ...prev,
          distractingSites: {
            ...prev.distractingSites,
            pauseBeforeOpening: nextValue,
          },
        }));
        if (isAuthenticatedRef.current) {
          void patchSettingsApi({
            distractingSites: { pauseBeforeOpening: nextValue },
          }).catch((err) => {
            console.warn("[api] failed to sync distractingSites setting:", err);
          });
        }
      }
    },
    [],
  );

  const handleSaveSettingsData = useCallback((next: SettingsData) => {
    setSettingsData(next);
    setSettings((prev) => ({
      ...prev,
      attentionCheck: next.attentionCheck.useCamera,
      fiveSecondPause: next.distractingSites.pauseBeforeOpening,
      pauseOnDistractingSites: next.distractingSites.pauseBeforeOpening,
    }));

    if (isAuthenticatedRef.current) {
      void putSettingsApi(next)
        .then((saved) => {
          setSettingsData(saved);
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  name: saved.user.name,
                  initial: saved.user.initial,
                }
              : prev,
          );
        })
        .catch((err) => {
          console.warn("[api] failed to save settings:", err);
        });
    }
  }, []);

  const aiChart = useMemo(
    () => buildFocusChartFromSamples(aiSamples),
    [aiSamples],
  );

  const localInsightsData: InsightsData = useMemo(
    () => buildInsightsFromSamples(aiSamples, insightRange),
    [aiSamples, insightRange],
  );

  const insightsData: InsightsData = useMemo(
    () =>
      isAuthenticated && remoteInsights ? remoteInsights : localInsightsData,
    [isAuthenticated, remoteInsights, localInsightsData],
  );

  const authBarValue: AuthBarContextValue = useMemo(
    () => ({
      isAuthenticated,
      email: profile?.email ?? authSession?.user?.email ?? null,
      planTier: profile?.plan_tier ?? null,
      syncing: cloudSyncing,
      onOpenAuth: () => setAuthModalOpen(true),
      onSignOut: handleSignOut,
    }),
    [isAuthenticated, profile, authSession, cloudSyncing, handleSignOut],
  );

  const dashboardData: DashboardData = useMemo(() => {
    const completed = tasks.filter((t) => Boolean(t.done)).length;
    const total = tasks.length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      ...BASE_DASHBOARD_DATA,
      user: activeUser,
      taskProgress: {
        ...BASE_DASHBOARD_DATA.taskProgress,
        percent,
      },
      stats: {
        inProgress: timerRunning ? 1 : 0,
        completed,
        upNext: Math.max(0, total - completed),
      },
      focus: {
        totalHours: aiChart.totalHours,
        rangeLabel: "This Week",
        peakLabel: aiChart.peakLabel,
        series: aiChart.series,
      },
      reminders: [
        {
          id: "r-1",
          label: "On-device gaze check",
          value: settings.attentionCheck ? "Active" : "Off",
          state: settings.attentionCheck ? "active" : "idle",
        },
        {
          id: "r-2",
          label: "Distracting tab pause",
          value: settings.fiveSecondPause ? "5s" : "Off",
          state: settings.fiveSecondPause ? "active" : "idle",
        },
        {
          id: "r-3",
          label: "Brown noise",
          value: settings.brownNoise ? "On" : "Off",
          state: settings.brownNoise ? "active" : "idle",
        },
      ],
      onDeviceNote: {
        title: "On-device privacy",
        subtitle: "Camera video is processed locally on your device.",
      },
    };
  }, [tasks, timerRunning, settings, activeUser, aiChart]);

  const handleCreateTask = useCallback((newTask: TodoTaskItem) => {
    const normalized: TodoTaskItem = {
      ...newTask,
      endTime:
        newTask.endTime ||
        computeEndTime(newTask.startTime, newTask.focusMinutes),
    };
    setTasks((prev) => [...prev, normalized]);

    if (isAuthenticatedRef.current) {
      void createTaskApi(normalized)
        .then((created) => {
          setTasks((prev) =>
            prev.map((t) => (t.id === normalized.id ? created : t)),
          );
        })
        .catch((err) => {
          console.warn("[api] failed to create task:", err);
        });
    }
  }, []);

  const handleUpdateTask = useCallback((updatedTask: TodoTaskItem) => {
    const normalized: TodoTaskItem = {
      ...updatedTask,
      endTime:
        updatedTask.endTime ||
        computeEndTime(updatedTask.startTime, updatedTask.focusMinutes),
    };
    setTasks((prev) =>
      prev.map((t) => (t.id === normalized.id ? normalized : t)),
    );

    if (isAuthenticatedRef.current) {
      if (isUuid(normalized.id)) {
        const { id, ...body } = normalized;
        void replaceTaskApi(id, body)
          .then((saved) => {
            setTasks((prev) =>
              prev.map((t) => (t.id === saved.id ? saved : t)),
            );
          })
          .catch((err) => {
            console.warn("[api] failed to update task:", err);
          });
      } else {
        void createTaskApi(normalized)
          .then((created) => {
            setTasks((prev) =>
              prev.map((t) => (t.id === normalized.id ? created : t)),
            );
          })
          .catch((err) => {
            console.warn("[api] failed to sync local task:", err);
          });
      }
    }
  }, []);

  const handleToggleTaskDone = useCallback((taskId: string) => {
    const existing = tasksRef.current.find((t) => t.id === taskId);
    if (!existing) return;
    const nextDone = !existing.done;

    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, done: nextDone } : t)),
    );

    if (isAuthenticatedRef.current && isUuid(taskId)) {
      void patchTaskApi(taskId, { done: nextDone }).catch((err) => {
        console.warn("[api] failed to toggle task done:", err);
      });
    }
  }, []);

  const handleRemoveTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (isAuthenticatedRef.current && isUuid(taskId)) {
      void deleteTaskApi(taskId).catch((err) => {
        console.warn("[api] failed to delete task:", err);
      });
    }
  }, []);

  // Extension popup: logged out -> jump straight to the full-tab login page.
  useEffect(() => {
    if (
      authReady &&
      !isAuthenticated &&
      isPopupView &&
      typeof chrome !== "undefined" &&
      typeof chrome.tabs?.create === "function"
    ) {
      openFullTabView("home");
    }
  }, [authReady, isAuthenticated, isPopupView]);

  // Login gate: nothing else renders without a session.
  if (!isAuthenticated) {
    if (!authReady) return <div className="min-h-screen bg-bg" />;
    if (isPopupView) {
      return (
        <div className="grid w-[340px] gap-3 bg-bg p-5 text-center text-xs text-zinc-100">
          <p>Log in to use AnchorPoint.</p>
          <button
            type="button"
            onClick={() => openFullTabView("home")}
            className="cursor-pointer rounded-md bg-black py-2 font-semibold"
          >
            Open login page
          </button>
        </div>
      );
    }
    return <LoginPage onAuthenticated={() => void syncFromBackend()} />;
  }

  if (isPopupView) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050a0b] p-2">
        <PopUp
          user={activeUser}
          tasks={tasks}
          currentTask={popupTask}
          noTaskLabel={popupNoTaskLabel}
          settings={settings}
          activeTaskId={popupTask?.id ?? null}
          phase={timerPhase}
          running={timerRunning}
          remainingSeconds={popupRemainingSeconds}
          totalSeconds={
            popupTask
              ? Math.max(
                  1,
                  Number(
                    timerPhase === "break"
                      ? popupTask.breakMinutes
                      : popupTask.focusMinutes,
                  ) || 25,
                ) * 60
              : activeMinutes * 60
          }
          nudgesAvoided={settings.nudgesAvoided}
          onToggleRunning={() => {
            handleToggleRunning();
            // The camera check runs in the dashboard tab, so open it on start.
            if (!timerRunning && timerPhase === "focus") {
              handleNavigate("timer");
              openFullTabView("timer");
            }
          }}
          onTakeBreak={handleTakeBreak}
          onEndSession={handleResetTimer}
          onToggleSetting={handleTogglePopupSetting}
          onOpenDashboard={() => {
            handleNavigate("home");
            openFullTabView("home");
          }}
          onOpenSettings={() => {
            handleNavigate("settings");
            openFullTabView("settings");
          }}
        />
      </div>
    );
  }

  let fullPageView: ReactNode;

  if (activeNav === "todo") {
    fullPageView = (
      <TodoList
        user={activeUser}
        tasks={tasks}
        todayIso={getLocalTodayIso()}
        activeRunningTaskId={
          (timerRunning || timerLocked) && timerMode === "task"
            ? (activeTask?.id ?? null)
            : null
        }
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onSignOut={handleSignOut}
        onCreateTask={handleCreateTask}
        onUpdateTask={handleUpdateTask}
        onToggleDone={handleToggleTaskDone}
        onRemoveTask={handleRemoveTask}
        onStartTask={handleStartTaskSession}
        filter={todoFilter}
        onFilterChange={setTodoFilter}
      />
    );
  } else if (activeNav === "timer") {
    fullPageView = (
      <FocusTimer
        user={activeUser}
        tasks={tasks}
        mode={timerMode}
        phase={timerPhase}
        selectedTaskId={activeTask?.id ?? ""}
        customMinutes={customMinutes}
        customBreakMinutes={customBreakMinutes}
        remainingSeconds={remainingSeconds}
        running={timerRunning}
        locked={timerLocked}
        statusNote={statusNote}
        aiMonitor={{
          attentionState: attentionMonitor.attentionState,
          cameraStatus: attentionMonitor.cameraStatus,
          distractionCount: attentionMonitor.distractionCount,
          lastDistractionReason: attentionMonitor.lastDistractionReason,
          audioMuted: attentionMonitor.audioMuted,
          canInspectTabs: attentionMonitor.canInspectTabs,
          error: attentionMonitor.error,
          attachPreviewVideo: attentionMonitor.attachPreviewVideo,
          onToggleAudioMute: () => {
            const muted = attentionMonitor.toggleAudioMute();
            showNotification(
              muted ? "Notification sound muted" : "Notification sound enabled",
              "info",
            );
          },
        }}
        sessionSummary={sessionSummary}
        onDismissSummary={() => setSessionSummary(null)}
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onSignOut={handleSignOut}
        onModeChange={(nextMode) => {
          if (timerRunning || timerLocked) return;
          const nextMins =
            nextMode === "task"
              ? Math.max(1, Number(activeTask?.focusMinutes) || 25)
              : Math.max(1, Number(customMinutes) || 25);
          const nextSecs = nextMins * 60;
          const taskId = activeTask?.id ?? selectedTaskId;

          setTimerMode(nextMode);
          setTimerPhase("focus");
          setRemainingSeconds(nextSecs);
          setTargetEndTime(null);

          broadcastTimerAction({
            timerMode: nextMode,
            timerPhase: "focus",
            selectedTaskId: taskId,
            customMinutes,
            customBreakMinutes,
            remainingSeconds: nextSecs,
            timerLocked: false,
            timerRunning: false,
            targetEndTime: null,
          });
        }}
        onSelectTask={handleSelectTask}
        onCustomMinutesChange={(mins) => {
          if (timerRunning || timerLocked) return;
          const safe = Math.max(1, Math.floor(Number(mins) || 1));
          const nextSecs =
            timerMode === "free" && timerPhase === "focus"
              ? safe * 60
              : remainingSeconds;
          const taskId = activeTask?.id ?? selectedTaskId;

          setCustomMinutes(safe);
          if (timerMode === "free" && timerPhase === "focus") {
            setRemainingSeconds(safe * 60);
            setTargetEndTime(null);
          }

          broadcastTimerAction({
            timerMode,
            timerPhase,
            selectedTaskId: taskId,
            customMinutes: safe,
            customBreakMinutes,
            remainingSeconds: nextSecs,
            timerLocked: false,
            timerRunning: false,
            targetEndTime: null,
          });
        }}
        onCustomBreakMinutesChange={(mins) => {
          if (timerRunning || timerLocked) return;
          const safe = Math.max(1, Math.floor(Number(mins) || 1));
          const nextSecs =
            timerMode === "free" && timerPhase === "break"
              ? safe * 60
              : remainingSeconds;
          const taskId = activeTask?.id ?? selectedTaskId;

          setCustomBreakMinutes(safe);
          if (timerMode === "free" && timerPhase === "break") {
            setRemainingSeconds(safe * 60);
            setTargetEndTime(null);
          }

          broadcastTimerAction({
            timerMode,
            timerPhase,
            selectedTaskId: taskId,
            customMinutes,
            customBreakMinutes: safe,
            remainingSeconds: nextSecs,
            timerLocked: false,
            timerRunning: false,
            targetEndTime: null,
          });
        }}
        onToggleRunning={handleToggleRunning}
        onTakeBreak={handleTakeBreak}
        onReset={handleResetTimer}
        onCompleteSession={handleCompleteSession}
      />
    );
  } else if (activeNav === "settings") {
    fullPageView = (
      <Settings
        data={settingsData}
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onSave={handleSaveSettingsData}
      />
    );
  } else if (activeNav === "insights") {
    fullPageView = (
      <Insights
        user={activeUser}
        data={insightsData}
        onRangeChange={setInsightRange}
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onDeviceNote={dashboardData.onDeviceNote}
      />
    );
  } else {
    fullPageView = (
      <Dashboard
        data={dashboardData}
        todoTasks={tasks}
        peakHours={insightsData.seriesByRange}
        activeNav={activeNav}
        menuOpen={menuOpen}
        timerRunning={timerRunning}
        timerLocked={timerLocked}
        timerPhase={timerPhase}
        breakMinutes={settingsData.breakLength}
        timerRemainingSeconds={remainingSeconds}
        activeSessionTask={homeSessionTask}
        aiMonitor={{
          attentionState: attentionMonitor.attentionState,
          cameraStatus: attentionMonitor.cameraStatus,
          distractionCount: attentionMonitor.distractionCount,
          lastDistractionReason: attentionMonitor.lastDistractionReason,
          audioMuted: attentionMonitor.audioMuted,
          canInspectTabs: attentionMonitor.canInspectTabs,
          error: attentionMonitor.error,
          attachPreviewVideo: attentionMonitor.attachPreviewVideo,
          onToggleAudioMute: () => {
            const muted = attentionMonitor.toggleAudioMute();
            showNotification(
              muted ? "Notification sound muted" : "Notification sound enabled",
              "info",
            );
          },
        }}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onSignOut={handleSignOut}
        onStartFocus={handleDashboardStartFocus}
        onToggleRunning={handleToggleRunning}
        onResetTimer={handleResetTimer}
        onTakeBreak={handleTakeBreak}
        onCompleteSession={handleCompleteSession}
        onSelectTask={handleSelectTask}
        onOpenTodo={(filter) => {
          setTodoFilter(filter);
          handleNavigate("todo");
        }}
        onTaskAction={(taskId) => {
          const candidate =
            tasks.find((t) => t.id === taskId && !t.done) ??
            tasks.find((t) => !t.done);
          if (candidate) {
            handleStartTaskSession(candidate);
          }
        }}
      />
    );
  }

  return (
    <AuthBarProvider value={authBarValue}>
      {fullPageView}
      <AttentionNotification
        audioMuted={attentionMonitor.audioMuted}
        onToggleMute={() => {
          attentionMonitor.toggleAudioMute();
        }}
      />
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => void syncFromBackend()}
      />
      <GlassModal
        open={Boolean(sessionSummary)}
        onClose={() => setSessionSummary(null)}
        labelledBy="global-session-summary-title"
        maxWidthClass="max-w-md"
      >
        {sessionSummary && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="global-session-summary-title"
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
                onClick={() => setSessionSummary(null)}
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
              onClick={() => setSessionSummary(null)}
              className={`mt-3 w-full cursor-pointer rounded-xl border border-accent/55 bg-accent/20 py-2 text-[0.625rem] font-semibold text-accent hover:bg-accent/30 ${SMOOTH_TRANSITION}`}
            >
              Close Summary
            </button>
          </div>
        )}
      </GlassModal>
    </AuthBarProvider>
  );
}

export default function App() {
  if (isNudgeWindow()) return <NudgeWindow />;
  return <MainApp />;
}

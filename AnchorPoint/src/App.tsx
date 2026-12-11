import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Dashboard, { type DashboardData } from "./Dashboard";
import FocusTimer, { type SessionPhase, type TimerMode } from "./FocusTimer";
import PopUp, { type PopupSettingsLike } from "./Pop-Up";
import Settings, {
  DEFAULT_SETTINGS as DEFAULT_SETTINGS_DATA,
  type SettingsData,
} from "./Settings";
import { type NavKey } from "./Shell";
import TodoList, {
  INITIAL_TODO_TASKS,
  computeEndTime,
  getLocalTodayIso,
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
    totalHours: 2.3,
    rangeLabel: "This Week",
    peakLabel: "1.2h · 12-11 (peak)",
    series: [
      { day: "12-11", value: 1.2 },
      { day: "12-12", value: 0.7 },
      { day: "12-13", value: 0.4 },
    ],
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
        typeof parsed.selectedTaskId === "string" && parsed.selectedTaskId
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

function openFullTabView(hashView: "home" | "settings") {
  if (typeof window === "undefined") return;
  const baseUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("index.html")
      : `${window.location.origin}${window.location.pathname}`;
  const targetUrl = `${baseUrl}?full=1#${hashView}`;

  if (typeof chrome !== "undefined" && chrome.tabs?.create) {
    chrome.tabs.create({ url: targetUrl });
    window.close?.();
    return;
  }

  window.open(targetUrl, "_blank", "noopener,noreferrer");
}

export default function App() {
  const instanceId = useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `inst-${Math.random().toString(36).slice(2, 10)}`,
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastAppliedUpdatedAt = useRef<number>(0);

  const [now, setNow] = useState<Date>(() => new Date());
  const [tasks, setTasks] = useState<TodoTaskItem[]>(readInitialTasks);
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

  const applyExternalTimerSnapshot = useCallback(
    (rawSnap: unknown) => {
      if (!rawSnap || typeof rawSnap !== "object") return;
      const snap = rawSnap as Partial<TimerSnapshot>;
      if (snap.senderId && snap.senderId === instanceId.current) return;

      const incomingTs =
        typeof snap.updatedAt === "number" ? snap.updatedAt : Date.now();
      if (incomingTs < lastAppliedUpdatedAt.current) return;
      lastAppliedUpdatedAt.current = incomingTs;

      const nextMode = snap.timerMode === "free" ? "free" : "task";
      const nextPhase = snap.timerPhase === "break" ? "break" : "focus";
      const nextTaskId =
        typeof snap.selectedTaskId === "string" && snap.selectedTaskId
          ? snap.selectedTaskId
          : selectedTaskId;
      const nextCustomMin =
        typeof snap.customMinutes === "number"
          ? Math.max(1, snap.customMinutes)
          : customMinutes;
      const nextBreakMin =
        typeof snap.customBreakMinutes === "number"
          ? Math.max(1, snap.customBreakMinutes)
          : customBreakMinutes;

      const {
        rem,
        running,
        targetEndTime: nextEnd,
      } = computeRemainingFromSnapshot(snap, remainingSeconds);

      setTimerMode(nextMode);
      setTimerPhase(nextPhase);
      if (nextTaskId) setSelectedTaskId(nextTaskId);
      setCustomMinutes(nextCustomMin);
      setCustomBreakMinutes(nextBreakMin);
      setRemainingSeconds(rem);
      setTargetEndTime(nextEnd);
      setTimerRunning(running);
      setTimerLocked(Boolean(snap.timerLocked || running));
    },
    [selectedTaskId, customMinutes, customBreakMinutes, remainingSeconds],
  );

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

    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("resize", onResize);

    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(
        [
          STORAGE_KEYS.tasks,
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
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onChromeStorageChanged);
      }
      if (bc) {
        bc.close();
        channelRef.current = null;
      }
    };
  }, [applyExternalTimerSnapshot]);

  useEffect(() => {
    if (!timerRunning || !targetEndTime) return;

    const tick = () => {
      const left = Math.max(0, Math.ceil((targetEndTime - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        setTimerRunning(false);
        setTargetEndTime(null);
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
      setStatusNote(`Fokus dimulai: ${task.title}`);
      handleNavigate("timer");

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
    [customMinutes, customBreakMinutes, broadcastTimerAction, handleNavigate],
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
          setStatusNote(`Fokus dimulai: ${matched.title}`);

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
      setStatusNote("Free focus session dimulai.");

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
    setStatusNote(`Break dimulai (${breakMins}m).`);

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
    setStatusNote("Timer di-reset.");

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

  const handleCompleteSession = useCallback(() => {
    const taskId = activeTask?.id ?? selectedTaskId;
    const focusMins =
      timerMode === "task"
        ? Math.max(1, Number(activeTask?.focusMinutes) || 25)
        : Math.max(1, Number(customMinutes) || 25);
    const nextSecs = focusMins * 60;

    setTimerRunning(false);
    setTimerLocked(false);
    setTargetEndTime(null);
    setTimerPhase("focus");
    setRemainingSeconds(nextSecs);

    if (timerPhase === "break") {
      setStatusNote("Break selesai. Siap lanjut fokus.");
    } else if (timerMode === "task" && activeTask) {
      setTasks((prev) =>
        prev.map((t) => (t.id === activeTask.id ? { ...t, done: true } : t)),
      );
      setStatusNote(`Task "${activeTask.title}" selesai!`);
    } else {
      setStatusNote("Sesi fokus selesai.");
    }

    broadcastTimerAction({
      timerMode,
      timerPhase: "focus",
      selectedTaskId: taskId,
      customMinutes,
      customBreakMinutes,
      remainingSeconds: nextSecs,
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
    broadcastTimerAction,
  ]);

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
      } else if (key === "fiveSecondPause") {
        setSettingsData((prev) => ({
          ...prev,
          distractingSites: {
            ...prev.distractingSites,
            pauseBeforeOpening: nextValue,
          },
        }));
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
  }, []);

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
  }, [tasks, timerRunning, settings, activeUser]);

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
          onToggleRunning={handleToggleRunning}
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

  if (activeNav === "todo") {
    return (
      <TodoList
        user={activeUser}
        tasks={tasks}
        todayIso={getLocalTodayIso()}
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onCreateTask={(newTask) => {
          const normalized: TodoTaskItem = {
            ...newTask,
            endTime:
              newTask.endTime ||
              computeEndTime(newTask.startTime, newTask.focusMinutes),
          };
          setTasks((prev) => [...prev, normalized]);
        }}
        onUpdateTask={(updatedTask) => {
          const normalized: TodoTaskItem = {
            ...updatedTask,
            endTime:
              updatedTask.endTime ||
              computeEndTime(updatedTask.startTime, updatedTask.focusMinutes),
          };
          setTasks((prev) =>
            prev.map((t) => (t.id === normalized.id ? normalized : t)),
          );
        }}
        onToggleDone={(taskId) => {
          setTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
          );
        }}
        onRemoveTask={(taskId) => {
          setTasks((prev) => prev.filter((t) => t.id !== taskId));
        }}
        onStartTask={handleStartTaskSession}
      />
    );
  }

  if (activeNav === "timer") {
    return (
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
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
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
  }

  if (activeNav === "settings") {
    return (
      <Settings
        data={settingsData}
        activeNav={activeNav}
        menuOpen={menuOpen}
        onMenuToggle={setMenuOpen}
        onNavigate={handleNavigate}
        onSave={handleSaveSettingsData}
      />
    );
  }

  return (
    <Dashboard
      data={dashboardData}
      todoTasks={tasks}
      activeNav={activeNav}
      menuOpen={menuOpen}
      timerRunning={timerRunning}
      timerLocked={timerLocked}
      timerRemainingSeconds={remainingSeconds}
      activeSessionTask={timerMode === "task" ? activeTask : null}
      onMenuToggle={setMenuOpen}
      onNavigate={handleNavigate}
      onStartFocus={handleDashboardStartFocus}
      onResetTimer={handleResetTimer}
      onTaskAction={(taskId) => {
        const candidate = tasks.find((t) => !t.done);
        if (candidate) {
          handleStartTaskSession(candidate);
        } else {
          handleNavigate("timer");
        }
        void taskId;
      }}
    />
  );
}

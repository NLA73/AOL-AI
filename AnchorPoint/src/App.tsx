import { useEffect, useMemo, useRef, useState } from "react";
import Dashboard, { type DashboardData } from "./Dashboard";
import TodoList, { INITIAL_TODO_TASKS, type TodoTaskItem } from "./TodoList";
import FocusTimer, { type SessionPhase, type TimerMode } from "./FocusTimer";
import Insights, { INITIAL_INSIGHTS } from "./Insights";
import Settings, { DEFAULT_SETTINGS, type SettingsData } from "./Settings";
import type { NavKey } from "./Shell";

const STORAGE_NAV_KEY = "anchorpoint.activeNav.v1";
const STORAGE_TASKS_KEY = "anchorpoint.todoTasks.v1";
const STORAGE_SETTINGS_KEY = "anchorpoint.settings.v1";

const INITIAL_DASHBOARD: DashboardData = {
  user: { name: "Maya", initial: "M" },
  taskProgress: { percent: 0, caption: "of scheduled tasks done" },
  stats: { inProgress: 1, completed: 0, upNext: 3 },
  session: {
    tag: "Deep Focus",
    window: "09:00 – 10:30",
    title: "Write thesis methodology section",
    remainingSeconds: 1500,
    percentLeft: 100,
  },
  focus: {
    totalHours: 14.5,
    rangeLabel: "This Week",
    series: [
      { day: "Mon", value: 1.8 },
      { day: "Tue", value: 2.4 },
      { day: "Wed", value: 3.2 },
      { day: "Thu", value: 2.1 },
      { day: "Fri", value: 2.9 },
      { day: "Sat", value: 1.4 },
      { day: "Sun", value: 1.1 },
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
    },
    {
      id: "q-3",
      time: "14:30",
      title: "Send lab dataset summary",
      tag: "Quick",
      variant: "quick",
      action: "Start",
    },
  ],
  reminders: [
    {
      id: "r-1",
      label: "On-device gaze check",
      value: "Active",
      state: "active",
    },
    { id: "r-2", label: "Distracting tab pause", value: "5s", state: "active" },
    { id: "r-3", label: "Rest interval", value: "5 min", state: "idle" },
  ],
  reminderSource: "Local policy",
  onDeviceNote: {
    title: "On-device gaze active",
    subtitle: "Processed locally",
  },
};

function loadSavedNav(): NavKey {
  try {
    const raw = window.localStorage.getItem(STORAGE_NAV_KEY);
    if (
      raw === "home" ||
      raw === "todo" ||
      raw === "timer" ||
      raw === "insights" ||
      raw === "settings"
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "home";
}

function loadSavedTasks(): TodoTaskItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_TASKS_KEY);
    if (!raw) return INITIAL_TODO_TASKS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore storage errors
  }
  return INITIAL_TODO_TASKS;
}

function loadSavedSettings(): SettingsData {
  try {
    const raw = window.localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavKey>(() => loadSavedNav());
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [tasks, setTasks] = useState<TodoTaskItem[]>(() => loadSavedTasks());
  const [settings, setSettings] = useState<SettingsData>(() =>
    loadSavedSettings(),
  );
  const [signedOutBanner, setSignedOutBanner] = useState<boolean>(false);

  const selectableTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const [timerMode, setTimerMode] = useState<TimerMode>("free");
  const [timerPhase, setTimerPhase] = useState<SessionPhase>("focus");
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    () => selectableTasks[0]?.id ?? "",
  );
  const [lockedSessionTaskId, setLockedSessionTaskId] = useState<string | null>(
    null,
  );
  const [customMinutes, setCustomMinutes] = useState<number>(25);
  const [customBreakMinutes, setCustomBreakMinutes] = useState<number>(5);

  const activeTask = useMemo(
    () =>
      selectableTasks.find((t) => t.id === selectedTaskId) ??
      selectableTasks[0] ??
      null,
    [selectableTasks, selectedTaskId],
  );

  const lockedSessionTask = useMemo(
    () =>
      lockedSessionTaskId
        ? (tasks.find((t) => t.id === lockedSessionTaskId) ?? null)
        : null,
    [tasks, lockedSessionTaskId],
  );

  const breakMinutes = useMemo(
    () =>
      timerMode === "task"
        ? Math.max(1, activeTask?.breakMinutes ?? 5)
        : Math.max(1, Math.min(120, Number(customBreakMinutes) || 5)),
    [timerMode, activeTask, customBreakMinutes],
  );

  const focusMinutes = useMemo(
    () =>
      timerMode === "task"
        ? Math.max(1, activeTask?.focusMinutes ?? 25)
        : Math.max(1, Math.min(240, Number(customMinutes) || 25)),
    [timerMode, activeTask, customMinutes],
  );

  const activeMinutes = timerPhase === "break" ? breakMinutes : focusMinutes;

  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerLocked, setTimerLocked] = useState<boolean>(false);
  const [timerStatusNote, setTimerStatusNote] = useState<string>("");

  const savedFocusSecondsRef = useRef<number | null>(null);
  const savedFocusLockedRef = useRef<boolean>(false);
  const skipNextResetRef = useRef<boolean>(false);
  const prevConfigKeyRef = useRef<string>(
    `${timerMode}|${timerPhase}|${activeTask?.id ?? ""}|${activeMinutes}`,
  );

  useEffect(() => {
    const configKey = `${timerMode}|${timerPhase}|${activeTask?.id ?? ""}|${activeMinutes}`;
    if (prevConfigKeyRef.current === configKey) return;
    prevConfigKeyRef.current = configKey;

    if (skipNextResetRef.current) {
      skipNextResetRef.current = false;
      return;
    }

    savedFocusSecondsRef.current = null;
    savedFocusLockedRef.current = false;
    setTimerRunning(false);
    setRemainingSeconds(activeMinutes * 60);
  }, [timerMode, timerPhase, activeTask?.id, activeMinutes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_NAV_KEY, activeNav);
    } catch {
      // ignore storage errors
    }
  }, [activeNav]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(tasks));
    } catch {
      // ignore storage errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_SETTINGS_KEY,
        JSON.stringify(settings),
      );
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    if (!signedOutBanner) return;
    const timer = window.setTimeout(() => {
      setSignedOutBanner(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [signedOutBanner]);

  const resumeSavedFocusAfterBreak = (noteMessage: string) => {
    const restoredSeconds =
      savedFocusSecondsRef.current !== null
        ? savedFocusSecondsRef.current
        : focusMinutes * 60;
    const restoredLocked = savedFocusLockedRef.current;

    savedFocusSecondsRef.current = null;
    savedFocusLockedRef.current = false;

    skipNextResetRef.current = true;
    setTimerPhase("focus");
    setRemainingSeconds(restoredSeconds);
    setTimerRunning(false);
    setTimerLocked(restoredLocked);
    setTimerStatusNote(noteMessage);
  };

  const completeCurrentSession = () => {
    if (timerPhase === "break") {
      resumeSavedFocusAfterBreak(
        "Break selesai — timer utama dipulihkan (auto pause), klik Start untuk melanjutkan.",
      );
      return;
    }

    savedFocusSecondsRef.current = null;
    savedFocusLockedRef.current = false;
    setTimerRunning(false);
    setTimerLocked(false);
    setLockedSessionTaskId(null);

    if (timerMode === "task" && activeTask) {
      setTasks((prev) =>
        prev.map((item) =>
          item.id === activeTask.id ? { ...item, done: true } : item,
        ),
      );
      setTimerStatusNote(
        `Task "${activeTask.title}" selesai & masuk Done (+Task Progress di Dashboard).`,
      );
    } else {
      setTimerStatusNote(
        "Free timer selesai — mode timer biasa tidak mengubah Task Progress di Dashboard.",
      );
    }
    setRemainingSeconds(focusMinutes * 60);
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          completeCurrentSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  });

  const handleTakeBreak = () => {
    if (timerPhase === "break") return;

    if (savedFocusSecondsRef.current === null) {
      savedFocusSecondsRef.current = remainingSeconds;
      savedFocusLockedRef.current = timerLocked || timerRunning;
    }

    skipNextResetRef.current = true;
    setTimerPhase("break");
    setRemainingSeconds(breakMinutes * 60);
    setTimerRunning(true);
    setTimerLocked(true);
    setTimerStatusNote(
      `Timer utama di-pause — break ${breakMinutes} menit berjalan, setelah habis lanjut ke timer utama terakhir.`,
    );
  };

  const handleResetTimer = () => {
    savedFocusSecondsRef.current = null;
    savedFocusLockedRef.current = false;
    skipNextResetRef.current = true;
    setTimerRunning(false);
    setTimerLocked(false);
    setLockedSessionTaskId(null);
    setTimerPhase("focus");
    setRemainingSeconds(focusMinutes * 60);
    setTimerStatusNote("");
  };

  const currentUser = settings.user || INITIAL_DASHBOARD.user;

  const handleCreateTask = (newTask: TodoTaskItem) => {
    setTasks((prev) => [...prev, newTask]);
  };

  const handleUpdateTask = (updated: TodoTaskItem) => {
    setTasks((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleToggleDone = (taskId: string) => {
    setTasks((prev) =>
      prev.map((item) =>
        item.id === taskId ? { ...item, done: !item.done } : item,
      ),
    );
  };

  const handleRemoveTask = (taskId: string) => {
    setTasks((prev) => prev.filter((item) => item.id !== taskId));
  };

  const handleStartTaskInTimer = (task: TodoTaskItem) => {
    savedFocusSecondsRef.current = null;
    savedFocusLockedRef.current = false;
    skipNextResetRef.current = true;
    setTimerMode("task");
    setTimerPhase("focus");
    setSelectedTaskId(task.id);
    setLockedSessionTaskId(task.id);
    setRemainingSeconds(Math.max(1, task.focusMinutes) * 60);
    setTimerRunning(true);
    setTimerLocked(true);
    setTimerStatusNote("");
    setActiveNav("timer");
  };

  const handleStartFocusFromDashboard = (taskId?: string | null) => {
    if (taskId) {
      const matched = tasks.find((t) => t.id === taskId);
      if (matched) {
        handleStartTaskInTimer(matched);
        return;
      }
    }
    setActiveNav("timer");
  };

  const handleSignOut = () => {
    setSignedOutBanner(true);
    setActiveNav("home");
  };

  const dashboardData: DashboardData = {
    ...INITIAL_DASHBOARD,
    user: currentUser,
  };

  return (
    <>
      {signedOutBanner && (
        <div className="fixed bottom-4 right-4 z-[999] flex items-center gap-3 rounded-2xl border border-accent/40 bg-[#0b1112]/95 px-3.5 py-2 text-[0.5938rem] text-zinc-100 shadow-xl backdrop-blur-xl">
          <span>You have signed out.</span>
          <button
            type="button"
            onClick={() => setSignedOutBanner(false)}
            className="cursor-pointer font-semibold text-accent hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeNav === "home" && (
        <Dashboard
          data={dashboardData}
          todoTasks={tasks}
          activeNav={activeNav}
          menuOpen={menuOpen}
          timerRunning={timerRunning}
          timerLocked={timerLocked}
          timerRemainingSeconds={remainingSeconds}
          activeSessionTask={
            lockedSessionTask ?? (timerMode === "task" ? activeTask : null)
          }
          onMenuToggle={setMenuOpen}
          onNavigate={setActiveNav}
          onSignOut={handleSignOut}
          onStartFocus={handleStartFocusFromDashboard}
          onResetTimer={handleResetTimer}
        />
      )}

      {activeNav === "todo" && (
        <TodoList
          user={currentUser}
          tasks={tasks}
          activeNav={activeNav}
          menuOpen={menuOpen}
          onMenuToggle={setMenuOpen}
          onNavigate={setActiveNav}
          onSignOut={handleSignOut}
          onCreateTask={handleCreateTask}
          onUpdateTask={handleUpdateTask}
          onToggleDone={handleToggleDone}
          onRemoveTask={handleRemoveTask}
          onStartTask={handleStartTaskInTimer}
        />
      )}

      {activeNav === "timer" && (
        <FocusTimer
          user={currentUser}
          tasks={tasks}
          mode={timerMode}
          phase={timerPhase}
          selectedTaskId={activeTask?.id ?? ""}
          customMinutes={customMinutes}
          customBreakMinutes={customBreakMinutes}
          remainingSeconds={remainingSeconds}
          running={timerRunning}
          locked={timerLocked}
          statusNote={timerStatusNote}
          activeNav={activeNav}
          menuOpen={menuOpen}
          onMenuToggle={setMenuOpen}
          onNavigate={setActiveNav}
          onSignOut={handleSignOut}
          onModeChange={(nextMode) => {
            if (timerRunning || timerLocked) return;
            setTimerMode(nextMode);
            setTimerPhase("focus");
            setTimerStatusNote("");
          }}
          onSelectTask={(taskId) => {
            if (timerRunning || timerLocked) return;
            setSelectedTaskId(taskId);
            setTimerPhase("focus");
          }}
          onCustomMinutesChange={(val) => {
            if (timerRunning || timerLocked) return;
            setCustomMinutes(val);
          }}
          onCustomBreakMinutesChange={(val) => {
            if (timerRunning || timerLocked) return;
            setCustomBreakMinutes(val);
          }}
          onToggleRunning={() => {
            setTimerRunning((prev) => {
              const nextRunning = !prev;
              if (nextRunning) {
                setTimerLocked(true);
                if (timerMode === "task" && activeTask) {
                  setLockedSessionTaskId(activeTask.id);
                }
              }
              return nextRunning;
            });
          }}
          onTakeBreak={handleTakeBreak}
          onReset={handleResetTimer}
          onCompleteSession={completeCurrentSession}
        />
      )}

      {activeNav === "insights" && (
        <Insights
          user={currentUser}
          data={INITIAL_INSIGHTS}
          activeNav={activeNav}
          menuOpen={menuOpen}
          onMenuToggle={setMenuOpen}
          onNavigate={setActiveNav}
        />
      )}

      {activeNav === "settings" && (
        <Settings
          data={settings}
          activeNav={activeNav}
          menuOpen={menuOpen}
          onMenuToggle={setMenuOpen}
          onNavigate={setActiveNav}
          onSave={setSettings}
        />
      )}
    </>
  );
}

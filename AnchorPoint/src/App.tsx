import { useEffect, useState } from "react";
import Dashboard, { type DashboardData } from "./dashboard";
import TodoList;

const STORAGE_KEY = "dashboard";

// Data contoh: dipakai kalau storage masih kosong
const DEMO: DashboardData = {
  user: { name: "Maya", initial: "M" },
  taskProgress: { percent: 64, caption: "completed today" },
  stats: { inProgress: 3, completed: 8, upNext: 4 },
  session: {
    tag: "Deep work · 25m",
    window: "Peak window",
    title: "Draft Literature Review Intro",
    remainingSeconds: 1500,
    percentLeft: 73,
  },
  focus: {
    totalHours: 24.9,
    rangeLabel: "last 7 days",
    series: [
      { day: "Mon", value: 1.2 },
      { day: "Tue", value: 2.1 },
      { day: "Wed", value: 1.5 },
      { day: "Thu", value: 3.1 },
      { day: "Fri", value: 4.2 },
      { day: "Sat", value: 2.6 },
      { day: "Sun", value: 3.4 },
    ],
  },
  tasks: [
    {
      id: "1",
      time: "09:30-10:00",
      title: "Draft Literature Review Intro",
      tag: "Deep work",
      variant: "deep",
      action: "Active",
      active: true,
    },
    {
      id: "2",
      time: "10:15-10:40",
      title: "Annotate Cognitive Load Paper",
      tag: "Reading",
      variant: "reading",
      action: "Set focus",
    },
    {
      id: "3",
      time: "14:00-14:15",
      title: "Reply to Advisor Feedback Email",
      tag: "Quick win",
      variant: "quick",
      action: "Set focus",
    },
  ],
  reminders: [
    {
      id: "a",
      label: "Peak focus window",
      value: "09:00-11:00",
      state: "active",
    },
    { id: "b", label: "Eye rest & hydration", value: "in 21m" },
    { id: "c", label: "5x pause shield", value: "Active", state: "active" },
  ],
  reminderSource: "On-device",
  onDeviceNote: {
    title: "On-device focus acti…",
    subtitle: "Scoliled enabled",
  },
};

// Hook: baca data dari chrome.storage dan ikuti kalau berubah
function useDashboardData() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    // Di luar ekstensi (mis. `vite dev`), chrome.storage tidak ada → pakai data contoh
    if (typeof chrome === "undefined" || !chrome.storage) {
      setData(DEMO);
      return;
    }

    chrome.storage.local.get(STORAGE_KEY);
    chrome.storage.local
      .get(STORAGE_KEY)
      .then((r) =>
        setData((r[STORAGE_KEY] as DashboardData | undefined) ?? DEMO),
      );

    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && changes[STORAGE_KEY]?.newValue)
        setData(changes[STORAGE_KEY].newValue as DashboardData);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);

  return data;
}

export default function App() {
  const data = useDashboardData();
  if (!data) return <p className="p-6 text-muted">Loading…</p>;

  return (
    <Dashboard
      data={data}
      onAddTask={(title) => console.log("tambah task:", title)}
      onStartFocus={() => console.log("mulai fokus")}
      onResetTimer={() => console.log("reset timer")}
      onTaskAction={(id) => console.log("set focus:", id)}
      onNavigate={(key) => console.log("pindah ke:", key)}
    />
  );
}

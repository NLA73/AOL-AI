import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  AppShell,
  Dot,
  GlassCard,
  GlassModal,
  ROUND_BTN,
  SMOOTH_TRANSITION,
  type NavKey,
} from "./Shell";
export type { NavKey };

export type TodoFilterCategory = "upcoming" | "today" | "overdue" | "done";

export interface TodoTaskItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (contoh: "09:00")
  endTime: string; // HH:mm (otomatis startTime + focusMinutes)
  focusMinutes: number;
  breakMinutes: number;
  notifyWhenDistracted: boolean;
  description?: string;
  done?: boolean;
  coverImage?: string;
}

export interface TodoListProps {
  user: { name: string; initial: string };
  tasks: TodoTaskItem[];
  todayIso?: string;
  activeRunningTaskId?: string | null;
  activeNav?: NavKey;
  menuOpen?: boolean;
  onDeviceNote?: { title: string; subtitle: string };
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSignOut?: () => void;
  onCreateTask?: (task: TodoTaskItem) => void;
  onUpdateTask?: (task: TodoTaskItem) => void;
  onToggleDone?: (taskId: string) => void;
  onRemoveTask?: (taskId: string) => void;
  onStartTask?: (task: TodoTaskItem) => void;
  /** Tab yang sedang dibuka (dikontrol dari luar, mis. dari angka di Dashboard) */
  filter?: TodoFilterCategory;
  onFilterChange?: (filter: TodoFilterCategory) => void;
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const DEFAULT_COVER_IMAGE = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 320">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1516"/>
      <stop offset="55%" stop-color="#0e1e20"/>
      <stop offset="100%" stop-color="#091012"/>
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="28%" r="45%">
      <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="320" fill="url(#bg)"/>
  <rect width="640" height="320" fill="url(#glow)"/>
  <circle cx="480" cy="95" r="72" fill="none" stroke="#2dd4bf" stroke-opacity="0.22" stroke-width="2"/>
  <circle cx="480" cy="95" r="46" fill="none" stroke="#2dd4bf" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="6 6"/>
  <rect x="64" y="198" width="220" height="8" rx="4" fill="#ffffff" fill-opacity="0.12"/>
  <rect x="64" y="216" width="146" height="6" rx="3" fill="#2dd4bf" fill-opacity="0.45"/>
</svg>
`);

export const COVER_PRESETS: { id: string; label: string; src: string }[] = [
  {
    id: "desk-lamp",
    label: "Desk Lamp",
    src: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <rect width="320" height="180" fill="#0c1514"/>
        <circle cx="230" cy="52" r="42" fill="#f59e0b" fill-opacity="0.22"/>
        <path d="M210 38 L248 62 L236 74 L198 50 Z" fill="#2dd4bf" fill-opacity="0.5"/>
        <rect x="40" y="128" width="240" height="10" rx="5" fill="#ffffff" fill-opacity="0.12"/>
      </svg>
    `),
  },
  {
    id: "notes-glasses",
    label: "Study Notes",
    src: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <rect width="320" height="180" fill="#0b1218"/>
        <rect x="78" y="42" width="164" height="96" rx="8" fill="#17242b" stroke="#2dd4bf" stroke-opacity="0.35"/>
        <line x1="100" y1="70" x2="220" y2="70" stroke="#94a3b8" stroke-opacity="0.35" stroke-width="3"/>
        <line x1="100" y1="92" x2="195" y2="92" stroke="#2dd4bf" stroke-opacity="0.55" stroke-width="3"/>
      </svg>
    `),
  },
  {
    id: "laptop-session",
    label: "Deep Work",
    src: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <rect width="320" height="180" fill="#0a1416"/>
        <rect x="92" y="38" width="136" height="84" rx="6" fill="#132226" stroke="#2dd4bf" stroke-opacity="0.45"/>
        <rect x="68" y="124" width="184" height="8" rx="4" fill="#ffffff" fill-opacity="0.16"/>
      </svg>
    `),
  },
  {
    id: "calm-grid",
    label: "Focus Grid",
    src: svgDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <rect width="320" height="180" fill="#0b1314"/>
        <path d="M0 45H320M0 90H320M0 135H320M80 0V180M160 0V180M240 0V180" stroke="#2dd4bf" stroke-opacity="0.11"/>
        <circle cx="160" cy="90" r="26" fill="#2dd4bf" fill-opacity="0.18" stroke="#2dd4bf" stroke-opacity="0.6"/>
      </svg>
    `),
  },
];

export function resolveCoverImage(coverImage?: string): string {
  const trimmed = coverImage?.trim();
  return trimmed ? trimmed : DEFAULT_COVER_IMAGE;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin)));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function computeEndTime(
  startTime: string,
  focusMinutes: number,
): string {
  const startMin = timeToMinutes(startTime);
  const safeStart = startMin >= 0 ? startMin : 9 * 60;
  const safeFocus = Math.max(1, Number(focusMinutes) || 1);
  return minutesToTime(safeStart + safeFocus);
}

export function computeFocusMinutesFromRange(
  startTime: string,
  endTime: string,
): number {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin < 0 || endMin < 0) return 1;
  const diff = endMin - startMin;
  return Math.max(1, diff);
}

export function findTaskConflict(
  allTasks: TodoTaskItem[],
  candidate: {
    id?: string;
    date: string;
    startTime: string;
    endTime: string;
  },
): TodoTaskItem | null {
  const startA = timeToMinutes(candidate.startTime);
  const endA = timeToMinutes(candidate.endTime);
  if (startA < 0 || endA < 0 || endA <= startA) return null;

  return (
    allTasks.find((t) => {
      if (t.done) return false;
      if (candidate.id && t.id === candidate.id) return false;
      if (t.date !== candidate.date) return false;
      const startB = timeToMinutes(t.startTime);
      const endB = timeToMinutes(
        computeEndTime(t.startTime, t.focusMinutes) || t.endTime,
      );
      if (startB < 0 || endB < 0 || endB <= startB) return false;
      return startA < endB && endA > startB;
    }) ?? null
  );
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

export const INITIAL_TODO_TASKS: TodoTaskItem[] = [
  {
    id: "t-1",
    title: "Draft Literature Review Intro",
    date: "2026-12-11",
    startTime: "09:00",
    endTime: "09:25",
    focusMinutes: 25,
    breakMinutes: 5,
    notifyWhenDistracted: true,
    done: true,
    coverImage: COVER_PRESETS[0].src,
  },
  {
    id: "t-2",
    title: "Annotate Cognitive Load Paper",
    date: "2026-12-11",
    startTime: "10:00",
    endTime: "10:30",
    focusMinutes: 30,
    breakMinutes: 5,
    notifyWhenDistracted: true,
    done: false,
    coverImage: COVER_PRESETS[1].src,
  },
  {
    id: "t-3",
    title: "Reply to Advisor Feedback Email",
    date: "2026-12-11",
    startTime: "14:00",
    endTime: "14:15",
    focusMinutes: 15,
    breakMinutes: 5,
    notifyWhenDistracted: false,
    done: false,
    coverImage: COVER_PRESETS[2].src,
  },
  {
    id: "t-4",
    title: "Outline Seminar Slide Deck",
    date: "2026-12-12",
    startTime: "09:00",
    endTime: "09:45",
    focusMinutes: 45,
    breakMinutes: 10,
    notifyWhenDistracted: true,
    done: false,
    coverImage: COVER_PRESETS[3].src,
  },
  {
    id: "t-5",
    title: "Clean Experiment CSV Dataset",
    date: "2026-12-13",
    startTime: "10:00",
    endTime: "10:25",
    focusMinutes: 25,
    breakMinutes: 5,
    notifyWhenDistracted: true,
    done: false,
  },
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_COVER_DATA_URL_LENGTH = 1_000_000;
const MAX_COVER_WIDTH = 1200;
const MAX_COVER_HEIGHT = 800;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Invalid image file."));
    img.src = src;
  });
}

async function compressCoverImage(file: File): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.length <= MAX_COVER_DATA_URL_LENGTH) {
    return rawDataUrl;
  }

  const img = await loadImageElement(rawDataUrl);
  const scale = Math.min(
    1,
    MAX_COVER_WIDTH / Math.max(1, img.naturalWidth),
    MAX_COVER_HEIGHT / Math.max(1, img.naturalHeight),
  );
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Image must be 1MB or smaller.");
  }
  ctx.drawImage(img, 0, 0, width, height);

  for (const mime of ["image/webp", "image/jpeg"] as const) {
    for (const quality of [0.82, 0.68, 0.52, 0.38]) {
      const encoded = canvas.toDataURL(mime, quality);
      if (encoded.length <= MAX_COVER_DATA_URL_LENGTH) {
        return encoded;
      }
    }
  }

  throw new Error(
    "Image is too large even after compression. Use an image under 1MB.",
  );
}

function TaskEditorModal({
  open,
  editingTask,
  defaultDate,
  existingTasks,
  onClose,
  onSave,
}: {
  open: boolean;
  editingTask: TodoTaskItem | null;
  defaultDate: string;
  existingTasks: TodoTaskItem[];
  onClose: () => void;
  onSave: (task: TodoTaskItem, isEdit: boolean) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("11:25");
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [breakMinutes, setBreakMinutes] = useState<number>(5);
  const [notifyWhenDistracted, setNotifyWhenDistracted] =
    useState<boolean>(true);
  const [done, setDone] = useState<boolean>(false);
  const [selectedCover, setSelectedCover] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      const safeFocus = Math.max(1, Number(editingTask.focusMinutes) || 1);
      setTitle(editingTask.title);
      setDescription(editingTask.description ?? "");
      setDate(editingTask.date);
      setStartTime(editingTask.startTime);
      setFocusMinutes(safeFocus);
      setEndTime(
        editingTask.endTime || computeEndTime(editingTask.startTime, safeFocus),
      );
      setBreakMinutes(Math.max(1, Number(editingTask.breakMinutes) || 5));
      setNotifyWhenDistracted(editingTask.notifyWhenDistracted);
      setDone(Boolean(editingTask.done));
      setSelectedCover(editingTask.coverImage ?? "");
    } else {
      const initialFocus = 25;
      const nowDate = new Date();
      const initialStart = minutesToTime(
        nowDate.getHours() * 60 + nowDate.getMinutes(),
      );
      setTitle("");
      setDescription("");
      setDate(defaultDate);
      setStartTime(initialStart);
      setFocusMinutes(initialFocus);
      setEndTime(computeEndTime(initialStart, initialFocus));
      setBreakMinutes(5);
      setNotifyWhenDistracted(true);
      setDone(false);
      setSelectedCover("");
    }
    setErrorMsg("");
  }, [open, editingTask, defaultDate]);

  const handleStartTimeChange = (nextStart: string) => {
    const safeFocus = Math.max(1, Number(focusMinutes) || 1);
    setStartTime(nextStart);
    setFocusMinutes(safeFocus);
    setEndTime(computeEndTime(nextStart, safeFocus));
    if (errorMsg) setErrorMsg("");
  };

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTime(nextEnd);
    setFocusMinutes(computeFocusMinutesFromRange(startTime, nextEnd));
    if (errorMsg) setErrorMsg("");
  };

  const handleFocusMinutesChange = (rawValue: string) => {
    const parsed = Number(rawValue);
    const safeFocus =
      rawValue === "" || Number.isNaN(parsed)
        ? 1
        : Math.max(1, Math.floor(parsed));
    setFocusMinutes(safeFocus);
    setEndTime(computeEndTime(startTime, safeFocus));
    if (errorMsg) setErrorMsg("");
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg("Image must be 10MB or smaller.");
      e.target.value = "";
      return;
    }
    try {
      const compressed = await compressCoverImage(file);
      setSelectedCover(compressed);
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Image must be 1MB or smaller.",
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleSave = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg("Task name is required.");
      return;
    }

    const sMin = timeToMinutes(startTime);
    if (sMin < 0) {
      setErrorMsg("Start time is required.");
      return;
    }

    const eMin = timeToMinutes(endTime);
    if (eMin < 0) {
      setErrorMsg("End time is required.");
      return;
    }

    if (eMin <= sMin) {
      setErrorMsg("End time must be later than start time.");
      return;
    }

    const safeFocus = Math.max(
      1,
      computeFocusMinutesFromRange(startTime, endTime),
    );

    const conflict = findTaskConflict(existingTasks, {
      id: editingTask?.id,
      date,
      startTime,
      endTime,
    });
    if (conflict) {
      setErrorMsg(
        `Time conflicts with "${conflict.title}" (${conflict.startTime}–${conflict.endTime}) on ${conflict.date}.`,
      );
      return;
    }

    const payload: TodoTaskItem = {
      id: editingTask?.id ?? `task-${Date.now()}`,
      title: cleanTitle,
      description: description.trim(),
      date,
      startTime,
      endTime,
      focusMinutes: safeFocus,
      breakMinutes: Math.max(1, Number(breakMinutes) || 5),
      notifyWhenDistracted,
      done,
      coverImage: resolveCoverImage(selectedCover),
    };

    onSave(payload, Boolean(editingTask));
    onClose();
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      labelledBy="task-editor-title"
      maxWidthClass="max-w-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="task-editor-title" className="text-[0.8125rem] font-semibold">
            {editingTask ? "Edit focus task" : "Create a focus task"}
          </h2>
          <p className="mt-0.5 text-[0.5312rem] text-muted">
            End time and focus time stay in sync automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={`${ROUND_BTN} size-6 text-[0.625rem] text-zinc-300`}
        >
          ✕
        </button>
      </div>

      {/* Cover Image + Presets */}
      <div className="mt-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[0.5625rem] font-semibold text-zinc-200">
            Cover image
          </label>
          {selectedCover && (
            <button
              type="button"
              onClick={() => setSelectedCover("")}
              className="cursor-pointer text-[0.5312rem] text-accent hover:underline"
            >
              Use default image
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        <div
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/14 bg-black/35 px-3 py-2.5 text-center hover:border-accent/45 hover:bg-accent/[0.04] ${SMOOTH_TRANSITION}`}
        >
          {selectedCover ? (
            <img
              src={resolveCoverImage(selectedCover)}
              alt="Selected cover preview"
              className="mb-1 h-14 w-full rounded-lg object-cover"
            />
          ) : (
            <div className="mb-1 grid size-6 place-items-center rounded-lg border border-accent/35 bg-accent/14 text-accent text-[0.625rem]">
              +
            </div>
          )}
          <span className="text-[0.5625rem] font-semibold text-zinc-100">
            {selectedCover ? "Change cover image" : "Upload cover image"}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[0.5312rem] text-muted">Presets:</span>
          <div className="flex items-center gap-1.5">
            {COVER_PRESETS.map((preset) => {
              const isPicked = selectedCover === preset.src;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.label}
                  onClick={() =>
                    setSelectedCover((prev) =>
                      prev === preset.src ? "" : preset.src,
                    )
                  }
                  className={`h-5 w-8 cursor-pointer overflow-hidden rounded border ${SMOOTH_TRANSITION} ${
                    isPicked
                      ? "scale-105 border-accent ring-1 ring-accent"
                      : "border-white/12 opacity-80 hover:opacity-100"
                  }`}
                >
                  <img
                    src={preset.src}
                    alt={preset.label}
                    className="size-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Task name & Date */}
      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-[1.35fr_1fr]">
        <div>
          <label
            htmlFor="task-name-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Task name
          </label>
          <input
            id="task-name-input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            placeholder="e.g. Draft Literature Review Intro"
            className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[0.5938rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        <div>
          <label
            htmlFor="task-desc-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Description (optional)
          </label>
          <textarea
            id="task-desc-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={160}
            placeholder="e.g. Summarize 3 papers and write the opening paragraph"
            className="w-full resize-none rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[0.5938rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        <div>
          <label
            htmlFor="task-date-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Date
          </label>
          <input
            id="task-date-input"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
            className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[0.5938rem] text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>
      </div>

      {/* Start Time & Editable End Time */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor="task-start-time"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Start time
          </label>
          <input
            id="task-start-time"
            type="time"
            value={startTime}
            onChange={(e) => handleStartTimeChange(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[0.5938rem] text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        <div>
          <label
            htmlFor="task-end-time"
            className="mb-1 flex items-center justify-between text-[0.5625rem] font-semibold text-zinc-200"
          >
            <span>End time</span>
            <span className="text-[0.4688rem] font-normal text-accent">
              Editable
            </span>
          </label>
          <input
            id="task-end-time"
            type="time"
            value={endTime}
            onChange={(e) => handleEndTimeChange(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-[0.5938rem] font-medium text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>
      </div>

      {/* Focus time (min 1, no max) & Break interval */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor="focus-time-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Focus time
          </label>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-2.5 py-1">
            <input
              id="focus-time-input"
              type="number"
              min={1}
              value={focusMinutes}
              onChange={(e) => handleFocusMinutesChange(e.target.value)}
              onBlur={(e) => handleFocusMinutesChange(e.target.value)}
              className="w-16 bg-transparent text-[0.5938rem] font-semibold text-accent focus-visible:outline-none"
            />
            <span className="text-[0.5312rem] text-muted">min</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="break-time-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Break interval
          </label>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-2.5 py-1">
            <input
              id="break-time-input"
              type="number"
              min={1}
              max={120}
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
              className="w-12 bg-transparent text-[0.5938rem] font-semibold text-zinc-100 focus-visible:outline-none"
            />
            <span className="text-[0.5312rem] text-muted">min</span>
          </div>
        </div>
      </div>

      {/* Notify & Done Status */}
      <div className="mt-2.5 grid gap-1.5">
        <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-white/10 bg-black/30 p-2">
          <input
            type="checkbox"
            checked={notifyWhenDistracted}
            onChange={(e) => setNotifyWhenDistracted(e.target.checked)}
            className="mt-0.5 size-3 accent-[#2dd4bf]"
          />
          <div>
            <b className="block text-[0.5938rem] font-semibold text-zinc-100">
              Notify me when distracted
            </b>
            <small className="text-[0.5rem] text-muted">
              Show a gentle nudge if attention drifts during this task.
            </small>
          </div>
        </label>

        {editingTask && (
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-accent/25 bg-accent/[0.05] px-2.5 py-1.5">
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => setDone(e.target.checked)}
              className="size-3 accent-[#2dd4bf]"
            />
            <span className="text-[0.5938rem] font-semibold text-accent">
              Mark task as Done
            </span>
          </label>
        )}
      </div>

      {errorMsg && (
        <p className="mt-2 rounded-lg border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-[0.5312rem] text-rose-200">
          {errorMsg}
        </p>
      )}

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onClose}
          className={`cursor-pointer rounded-xl border border-white/10 bg-white/5 py-1.5 text-[0.5938rem] font-semibold text-zinc-200 hover:bg-white/10 ${SMOOTH_TRANSITION}`}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          className={`cursor-pointer rounded-xl border border-accent/55 bg-accent/22 py-1.5 text-[0.5938rem] font-semibold text-accent hover:bg-accent/30 ${SMOOTH_TRANSITION}`}
        >
          ✓ {editingTask ? "Save Changes" : "Create Task"}
        </button>
      </div>
    </GlassModal>
  );
}

export default function TodoList({
  user,
  tasks,
  todayIso = getLocalTodayIso(),
  activeRunningTaskId = null,
  activeNav = "todo",
  menuOpen,
  onDeviceNote,
  onMenuToggle,
  onNavigate,
  onSignOut,
  onCreateTask,
  onUpdateTask,
  onToggleDone,
  onRemoveTask,
  onStartTask,
  filter,
  onFilterChange,
}: TodoListProps) {
  const [innerFilter, setInnerFilter] = useState<TodoFilterCategory>("today");
  const filterCategory = filter ?? innerFilter;
  const setFilterCategory = (next: TodoFilterCategory) => {
    setInnerFilter(next);
    onFilterChange?.(next);
  };
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<TodoTaskItem | null>(null);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = tasks.filter((item) => {
      const isDone = Boolean(item.done);
      let matchesCategory = false;
      if (filterCategory === "done") {
        matchesCategory = isDone;
      } else if (filterCategory === "today") {
        matchesCategory = !isDone && item.date === todayIso;
      } else if (filterCategory === "overdue") {
        matchesCategory = !isDone && item.date < todayIso;
      } else {
        matchesCategory = !isDone && item.date > todayIso;
      }

      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.date.toLowerCase().includes(q) ||
        item.startTime.toLowerCase().includes(q) ||
        computeEndTime(item.startTime, item.focusMinutes)
          .toLowerCase()
          .includes(q);

      return matchesCategory && matchesQuery;
    });

    return [...filtered].sort((a, b) => {
      const keyA = `${a.date}T${a.startTime || "00:00"}`;
      const keyB = `${b.date}T${b.startTime || "00:00"}`;
      if (keyA === keyB) return a.title.localeCompare(b.title);
      return sortOrder === "asc"
        ? keyA.localeCompare(keyB)
        : keyB.localeCompare(keyA);
    });
  }, [tasks, filterCategory, todayIso, searchQuery, sortOrder]);

  // Jumlah per tab (biar kelihatan kenapa "Remaining" di Dashboard ada angkanya)
  const counts = useMemo(
    () => ({
      today: tasks.filter((t) => !t.done && t.date === todayIso).length,
      upcoming: tasks.filter((t) => !t.done && t.date > todayIso).length,
      overdue: tasks.filter((t) => !t.done && t.date < todayIso).length,
      done: tasks.filter((t) => t.done).length,
    }),
    [tasks, todayIso],
  );

  const openCreateModal = () => {
    setEditingTask(null);
    setModalOpen(true);
  };

  const openEditModal = (task: TodoTaskItem) => {
    setEditingTask(task);
    setModalOpen(true);
  };

  const handleSaveModal = (payload: TodoTaskItem, isEdit: boolean) => {
    if (isEdit) {
      onUpdateTask?.(payload);
    } else {
      onCreateTask?.(payload);
    }
  };

  return (
    <AppShell
      title="To Do List"
      user={user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onSignOut={onSignOut}
      onDeviceNote={onDeviceNote}
    >
      <main className="flex flex-1 flex-col gap-2.5">
        <GlassCard className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/35 px-2.5 py-1 text-[0.5625rem] text-zinc-200">
              <span className="text-accent">▾</span>
              <span className="text-muted">View:</span>
              <select
                aria-label="Filter tasks by category"
                value={filterCategory}
                onChange={(e) =>
                  setFilterCategory(e.target.value as TodoFilterCategory)
                }
                className="cursor-pointer bg-transparent font-semibold text-zinc-100 focus-visible:outline-none"
              >
                <option value="today" className="bg-[#0b1112] text-zinc-100">
                  Today ({todayIso}) · {counts.today}
                </option>
                <option value="upcoming" className="bg-[#0b1112] text-zinc-100">
                  Upcoming · {counts.upcoming}
                </option>
                <option value="overdue" className="bg-[#0b1112] text-zinc-100">
                  Overdue · {counts.overdue}
                </option>
                <option value="done" className="bg-[#0b1112] text-zinc-100">
                  Done · {counts.done}
                </option>
              </select>
            </label>

            <span className="text-[0.5312rem] text-muted">
              {visibleTasks.length} tasks
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="w-30 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-[0.5625rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
            />

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className={`cursor-pointer rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[0.5312rem] font-semibold text-zinc-200 hover:bg-accent/15 hover:text-accent ${SMOOTH_TRANSITION}`}
            >
              Time {sortOrder === "asc" ? "↑" : "↓"}
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className={`cursor-pointer rounded-full border border-accent/55 bg-accent/20 px-3 py-1 text-[0.5625rem] font-semibold text-accent hover:bg-accent/30 ${SMOOTH_TRANSITION}`}
            >
              + Add Task
            </button>
          </div>
        </GlassCard>

        {visibleTasks.length === 0 ? (
          <GlassCard className="flex flex-1 flex-col items-center justify-center gap-1.5 py-10 text-center">
            <p className="text-[0.6562rem] font-semibold text-zinc-200">
              No tasks in {filterCategory}
            </p>
            <p className="text-[0.5312rem] text-muted">
              Switch the dropdown filter or click "+ Add Task" to create one.
            </p>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {visibleTasks.map((task) => {
              const isDone = Boolean(task.done);
              const isOverdue = !isDone && task.date < todayIso;
              const displayEndTime =
                task.endTime ||
                computeEndTime(task.startTime, task.focusMinutes);

              return (
                <GlassCard
                  key={task.id}
                  className={`flex flex-col gap-2 p-2.5 hover:border-white/15 ${SMOOTH_TRANSITION} ${
                    isDone ? "border-accent/25 opacity-85" : ""
                  }`}
                >
                  <div className="relative h-32 w-full overflow-hidden rounded-lg border border-white/8 bg-black/35">
                    <img
                      src={resolveCoverImage(task.coverImage)}
                      alt={task.title}
                      className="size-full object-cover"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded-full border border-white/12 bg-black/75 px-1.5 py-0.5 text-[0.4688rem] font-medium text-accent">
                      {task.startTime}–{displayEndTime}
                    </span>
                    <span
                      className={`absolute bottom-1.5 right-1.5 rounded-full border px-1.5 py-0.5 text-[0.4688rem] font-medium ${
                        isOverdue
                          ? "border-amber-400/40 bg-amber-950/80 text-amber-300"
                          : "border-white/12 bg-black/75 text-zinc-200"
                      }`}
                    >
                      {isOverdue ? "Overdue · " : ""}
                      {formatShortDate(task.date)}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <h2
                        className={`truncate text-[0.6562rem] font-semibold ${
                          isDone
                            ? "line-through text-zinc-400"
                            : "text-zinc-100"
                        }`}
                      >
                        {task.title}
                      </h2>
                      <button
                        type="button"
                        disabled={activeRunningTaskId === task.id}
                        onClick={() => openEditModal(task)}
                        className={`shrink-0 cursor-pointer rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[0.5rem] font-semibold text-zinc-200 hover:border-accent/45 hover:bg-accent/15 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 ${SMOOTH_TRANSITION}`}
                      >
                        Edit
                      </button>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.5rem] text-muted">
                      <span className="inline-flex items-center gap-1 text-accent">
                        <Dot on={!isDone} />{" "}
                        {isDone ? "Done" : `Focus ${task.focusMinutes}m`}
                      </span>
                      <span>☕ Break {task.breakMinutes}m</span>
                    </div>
                  </div>

                  <div className="mt-auto grid grid-cols-3 gap-1 pt-0.5">
                    <button
                      type="button"
                      disabled={Boolean(activeRunningTaskId) || isDone}
                      onClick={() => onStartTask?.(task)}
                      className={`cursor-pointer rounded-lg border py-1 text-[0.5rem] font-semibold disabled:cursor-not-allowed ${SMOOTH_TRANSITION} ${
                        activeRunningTaskId === task.id
                          ? "border-amber-400/45 bg-amber-400/15 text-amber-300"
                          : "border-accent/45 bg-accent/15 text-accent hover:bg-accent/25 disabled:opacity-45"
                      }`}
                    >
                      {activeRunningTaskId === task.id
                        ? "In Progress"
                        : "▶ Start"}
                    </button>
                    <button
                      type="button"
                      disabled={activeRunningTaskId === task.id}
                      onClick={() => onToggleDone?.(task.id)}
                      className={`cursor-pointer rounded-lg border py-1 text-[0.5rem] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${SMOOTH_TRANSITION} ${
                        isDone
                          ? "border-amber-400/35 bg-amber-400/12 text-amber-200 hover:bg-amber-400/20"
                          : "border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10"
                      }`}
                    >
                      {isDone ? "Undo" : "✓ Done"}
                    </button>
                    <button
                      type="button"
                      disabled={activeRunningTaskId === task.id}
                      onClick={() => onRemoveTask?.(task.id)}
                      className={`cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] py-1 text-[0.5rem] font-semibold text-zinc-300 hover:bg-rose-500/15 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-45 ${SMOOTH_TRANSITION}`}
                    >
                      🗑 Del
                    </button>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        )}
      </main>

      <TaskEditorModal
        open={modalOpen}
        editingTask={editingTask}
        defaultDate={todayIso}
        existingTasks={tasks}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveModal}
      />
    </AppShell>
  );
}

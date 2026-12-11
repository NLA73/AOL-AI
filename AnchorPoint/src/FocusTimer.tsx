import { AppShell, Dot, GLASS, type NavKey } from "./Shell";

/* ───────────── Types: bentuk data dari backend ───────────── */

export interface FocusTimerData {
  user: { name: string; initial: string };
  task: { title: string; durationLabel: string }; // "25 min"
  dayLabel: string; // "Today"
  modeLabel: string; // "Focus session" | "Break"
  remainingSeconds: number;
  running: boolean; // true → lingkaran berputar
  onDeviceNote?: { title: string; subtitle: string };
}

export interface FocusTimerProps {
  data: FocusTimerData;
  activeNav?: NavKey;
  menuOpen?: boolean;
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onToggle?: () => void; // play / pause
  onReset?: () => void;
  onBreak?: () => void;
  onPickDay?: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
const fmtHMS = (s: number) =>
  `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

/* ───────────── Cincin timer ───────────── */

// Lingkaran putih luar (dengan titik) dan busur tosca dalam berputar berlawanan arah.
// Animasi dijeda saat timer berhenti, jadi berhenti di posisi terakhir (bukan lompat ke awal).
function TimerRing({
  running,
  time,
  label,
}: {
  running: boolean;
  time: string;
  label: string;
}) {
  const motion = `motion-reduce:animate-none ${running ? "" : "[animation-play-state:paused]"}`;
  const R_IN = 98;
  const C_IN = 2 * Math.PI * R_IN;

  return (
    <div className="relative grid size-44 place-items-center">
      {/* Cincin luar + titik */}
      <div className={`absolute inset-0 animate-orbit ${motion}`}>
        <svg
          viewBox="0 0 200 200"
          className="size-full drop-shadow-[0_0_6px_rgba(255,255,255,.25)]"
          aria-hidden
        >
          <circle
            cx="100"
            cy="100"
            r="96"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle cx="100" cy="4" r="5" fill="#2dd4bf" />
        </svg>
      </div>

      {/* Cincin dalam + busur */}
      <div className={`absolute inset-[14%] animate-orbit-rev ${motion}`}>
        <svg viewBox="0 0 200 200" className="size-full" aria-hidden>
          <circle
            cx="100"
            cy="100"
            r={R_IN}
            fill="none"
            stroke="rgba(255,255,255,.14)"
            strokeWidth="2"
          />
          <circle
            cx="100"
            cy="100"
            r={R_IN}
            fill="none"
            stroke="#2dd4bf"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${C_IN * 0.25} ${C_IN}`}
            transform="rotate(-90 100 100)"
          />
        </svg>
      </div>

      <div className="relative text-center" role="timer" aria-live="off">
        <div className="text-[1.6rem] font-semibold tabular-nums leading-none">
          {time}
        </div>
        <small className="mt-1.5 block text-[0.5625rem] text-muted">
          {label}
        </small>
      </div>
    </div>
  );
}

/* ───────────── Halaman ───────────── */

export default function FocusTimer({
  data,
  activeNav = "timer",
  menuOpen,
  onMenuToggle,
  onNavigate,
  onToggle,
  onReset,
  onBreak,
  onPickDay,
}: FocusTimerProps) {
  return (
    <AppShell
      title="Focus Timer"
      user={data.user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onDeviceNote={data.onDeviceNote}
    >
      <div className="grid flex-1 place-items-center">
        <section className={`${GLASS} w-93 max-w-full rounded-3xl p-5`}>
          {/* Atas: nama tugas + pilihan hari */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[0.8125rem] font-semibold">
                <Dot /> {data.task.title}
              </h2>
              <small className="ml-3.5 text-[0.5625rem] text-muted">
                {data.task.durationLabel}
              </small>
            </div>
            <button
              onClick={onPickDay}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/8 bg-white/6 px-2.5 py-1.5 text-[0.5625rem] font-semibold hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3 text-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <rect x="4" y="5" width="16" height="15" rx="2" />
                <path d="M4 10h16M9 3v4M15 3v4" />
              </svg>
              {data.dayLabel}
              <svg
                viewBox="0 0 24 24"
                className="size-3 text-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </div>

          {/* Tengah: cincin + waktu */}
          <div className="mt-9 flex justify-center">
            <TimerRing
              running={data.running}
              time={fmtHMS(data.remainingSeconds)}
              label={data.modeLabel}
            />
          </div>

          {/* Bawah: kontrol */}
          <div className="mt-9 flex flex-col items-center gap-3">
            <button
              onClick={onToggle}
              aria-label={data.running ? "Jeda" : "Mulai"}
              aria-pressed={data.running}
              className="grid size-11 cursor-pointer place-items-center rounded-full border border-accent/40 bg-accent/15 text-accent shadow-[0_0_18px_rgba(45,212,191,.35)] hover:bg-accent/25 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {data.running ? (
                <svg
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="currentColor"
                  aria-hidden
                >
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            <div className="flex gap-2">
              <button
                onClick={onBreak}
                className="cursor-pointer rounded-full border border-white/8 bg-white/7 px-4 py-1.5 text-[0.5938rem] font-semibold hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
              >
                Take a Break
              </button>
              <button
                onClick={onReset}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border border-white/8 bg-white/4 px-4 py-1.5 text-[0.5938rem] font-semibold text-zinc-300 hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
              >
                ↻ Reset
              </button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

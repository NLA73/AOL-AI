import { useEffect, useState, type ReactNode } from "react";
import { AppShell, Dot, type NavKey } from "./Shell";
export type { NavKey };

export type FocusLength = 15 | 25 | 35 | 45;
export type BreakLength = 5 | 10 | 15;
export type AttentionSensitivity = "relaxed" | "balanced" | "sensitive";

export interface UserProfile {
  name: string;
  initial: string;
}

export interface SettingsData {
  user: UserProfile;
  focusLength: FocusLength;
  breakLength: BreakLength;
  suggestRestAfterLongSessions: boolean;
  /** Minutes of focus without a break before a rest is suggested. */
  restAfterMinutes: number;
  attentionCheck: {
    useCamera: boolean;
    sensitivity: AttentionSensitivity;
  };
  distractingSites: {
    pauseBeforeOpening: boolean;
    sites: string[];
  };
  reminders: {
    softChime: boolean;
    shortTextMessage: boolean;
    escalateIfDrifting: boolean;
    /** Seconds of continuous distraction before a reminder fires. */
    remindAfterSec: number;
  };
}

export interface SettingsProps {
  data: SettingsData;
  activeNav?: NavKey;
  menuOpen?: boolean;
  onDeviceNote?: { title: string; subtitle: string };
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSave?: (next: SettingsData) => void;
}

export const DEFAULT_SETTINGS: SettingsData = {
  user: {
    name: "Maya",
    initial: "M",
  },
  focusLength: 25,
  breakLength: 5,
  suggestRestAfterLongSessions: true,
  restAfterMinutes: 45,
  attentionCheck: {
    useCamera: true,
    sensitivity: "balanced",
  },
  distractingSites: {
    pauseBeforeOpening: true,
    sites: ["youtube.com", "instagram.com", "tiktok.com", "x.com"],
  },
  reminders: {
    softChime: true,
    shortTextMessage: true,
    escalateIfDrifting: true,
    remindAfterSec: 10,
  },
};

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ${
        checked
          ? "border-accent/60 bg-accent/85"
          : "border-white/15 bg-white/10"
      }`}
    >
      <span
        className={`inline-block size-4.5 rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-5.5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-white/8 bg-[#121616]/90 p-5 shadow-[0_14px_34px_rgba(0,0,0,0.4)] backdrop-blur-xl ${className}`}
    >
      {children}
    </section>
  );
}

function PillButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[0.75rem] font-medium transition-all duration-150 ${
        active
          ? "border-accent/55 bg-accent/18 text-accent shadow-[0_0_12px_rgba(45,212,191,0.14)]"
          : "border-white/8 bg-white/4 text-zinc-400 hover:border-white/15 hover:text-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}

const FOCUS_OPTIONS: FocusLength[] = [15, 25, 35, 45];
const BREAK_OPTIONS: BreakLength[] = [5, 10, 15];
const SENSITIVITY_OPTIONS: { value: AttentionSensitivity; label: string }[] = [
  { value: "relaxed", label: "Relaxed" },
  { value: "balanced", label: "Balanced" },
  { value: "sensitive", label: "Sensitive" },
];
const REMIND_AFTER_OPTIONS: { value: number; label: string }[] = [
  { value: 10, label: "10s" },
  { value: 20, label: "20s" },
  { value: 30, label: "30s" },
  { value: 60, label: "1m" },
  { value: 300, label: "5m" },
];

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .trim();
}

export default function Settings({
  data,
  activeNav = "settings",
  menuOpen,
  onDeviceNote,
  onMenuToggle,
  onNavigate,
  onSave,
}: SettingsProps) {
  const [draft, setDraft] = useState<SettingsData>(data);
  const [siteInput, setSiteInput] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(data);
  }, [data]);

  const commit = (updater: (prev: SettingsData) => SettingsData) => {
    setDraft((prev) => {
      const next = updater(prev);
      onSave?.(next);
      return next;
    });
    setSavedNotice(true);
  };

  useEffect(() => {
    if (!savedNotice) return;
    const t = window.setTimeout(() => setSavedNotice(false), 1800);
    return () => window.clearTimeout(t);
  }, [savedNotice]);

  const addSite = () => {
    const domain = normalizeDomain(siteInput);
    if (!domain) return;
    if (!draft.distractingSites.sites.includes(domain)) {
      commit((prev) => ({
        ...prev,
        distractingSites: {
          ...prev.distractingSites,
          sites: [...prev.distractingSites.sites, domain],
        },
      }));
    }
    setSiteInput("");
  };

  const removeSite = (site: string) => {
    commit((prev) => ({
      ...prev,
      distractingSites: {
        ...prev.distractingSites,
        sites: prev.distractingSites.sites.filter((s) => s !== site),
      },
    }));
  };

  return (
    <AppShell
      title="Settings"
      user={draft.user}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onDeviceNote={onDeviceNote}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 py-2">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Card 1: Focus timer */}
          <Card className="flex flex-col justify-between gap-5">
            <div className="flex items-start gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/12 text-sm text-accent">
                ◔
              </div>
              <div>
                <h2 className="text-[0.9375rem] font-semibold text-zinc-100">
                  Focus timer
                </h2>
                <p className="text-[0.75rem] text-zinc-400">
                  Default session and break lengths
                </p>
              </div>
            </div>

            <div className="grid gap-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[0.8125rem] text-zinc-300">Focus</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {FOCUS_OPTIONS.map((mins) => (
                    <PillButton
                      key={mins}
                      active={draft.focusLength === mins}
                      onClick={() =>
                        commit((prev) => ({ ...prev, focusLength: mins }))
                      }
                    >
                      {mins}m
                    </PillButton>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[0.8125rem] text-zinc-300">Break</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {BREAK_OPTIONS.map((mins) => (
                    <PillButton
                      key={mins}
                      active={draft.breakLength === mins}
                      onClick={() =>
                        commit((prev) => ({ ...prev, breakLength: mins }))
                      }
                    >
                      {mins}m
                    </PillButton>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/6 pt-3.5">
              <span className="text-[0.8125rem] font-medium text-zinc-200">
                Suggest a rest after {draft.restAfterMinutes || 45} min
              </span>
              <Toggle
                checked={draft.suggestRestAfterLongSessions}
                label="Suggest a rest after long sessions"
                onChange={(checked) =>
                  commit((prev) => ({
                    ...prev,
                    suggestRestAfterLongSessions: checked,
                  }))
                }
              />
            </div>
          </Card>

          {/* Card 2: Distracting sites */}
          <Card className="flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/12 text-sm text-accent">
                  🛡
                </div>
                <div>
                  <h2 className="text-[0.9375rem] font-semibold text-zinc-100">
                    Distracting sites
                  </h2>
                  <p className="text-[0.75rem] text-zinc-400">
                    Pause 5 seconds before opening
                  </p>
                </div>
              </div>
              <Toggle
                checked={draft.distractingSites.pauseBeforeOpening}
                label="Pause before opening distracting sites"
                onChange={(checked) =>
                  commit((prev) => ({
                    ...prev,
                    distractingSites: {
                      ...prev.distractingSites,
                      pauseBeforeOpening: checked,
                    },
                  }))
                }
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {draft.distractingSites.sites.map((site) => (
                <span
                  key={site}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.75rem] text-zinc-200"
                >
                  {site}
                  <button
                    type="button"
                    onClick={() => removeSite(site)}
                    aria-label={`Remove ${site}`}
                    className="cursor-pointer text-zinc-400 transition-colors hover:text-zinc-100"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addSite();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={siteInput}
                onChange={(e) => setSiteInput(e.target.value)}
                placeholder="Add website (e.g. reddit.com)"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/35 px-3.5 py-2 text-[0.75rem] text-zinc-100 placeholder:text-zinc-500 focus:border-accent/50 focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl border border-white/10 bg-white/8 px-4 py-2 text-[0.75rem] font-semibold text-zinc-200 transition-colors hover:border-accent/40 hover:bg-accent/15 hover:text-accent"
              >
                Add
              </button>
            </form>
          </Card>

          {/* Card 3: Attention check */}
          <Card className="flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/12 text-sm text-accent">
                  📷
                </div>
                <div>
                  <h2 className="text-[0.9375rem] font-semibold text-zinc-100">
                    Attention check
                  </h2>
                  <p className="text-[0.75rem] text-zinc-400">
                    Camera gaze detection on-device
                  </p>
                </div>
              </div>
              <Toggle
                checked={draft.attentionCheck.useCamera}
                label="Use camera for attention check"
                onChange={(checked) =>
                  commit((prev) => ({
                    ...prev,
                    attentionCheck: {
                      ...prev.attentionCheck,
                      useCamera: checked,
                    },
                  }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] text-zinc-300">
                Sensitivity
              </span>
              <div className="flex flex-wrap justify-end gap-1.5">
                {SENSITIVITY_OPTIONS.map((opt) => (
                  <PillButton
                    key={opt.value}
                    active={draft.attentionCheck.sensitivity === opt.value}
                    onClick={() =>
                      commit((prev) => ({
                        ...prev,
                        attentionCheck: {
                          ...prev.attentionCheck,
                          sensitivity: opt.value,
                        },
                      }))
                    }
                  >
                    {opt.label}
                  </PillButton>
                ))}
              </div>
            </div>
          </Card>

          {/* Card 4: Reminders */}
          <Card className="flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-full border border-amber-400/25 bg-amber-400/12 text-sm text-amber-300">
                  🔔
                </div>
                <div>
                  <h2 className="text-[0.9375rem] font-semibold text-zinc-100">
                    Reminders
                  </h2>
                  <p className="text-[0.75rem] text-zinc-400">
                    Escalate gently when distracted
                  </p>
                </div>
              </div>
              <Toggle
                checked={draft.reminders.escalateIfDrifting}
                label="Escalate gently when distracted"
                onChange={(checked) =>
                  commit((prev) => ({
                    ...prev,
                    reminders: {
                      ...prev.reminders,
                      escalateIfDrifting: checked,
                    },
                  }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] text-zinc-300">
                Remind after
              </span>
              <div className="flex flex-wrap justify-end gap-1.5">
                {REMIND_AFTER_OPTIONS.map((opt) => (
                  <PillButton
                    key={opt.value}
                    active={draft.reminders.remindAfterSec === opt.value}
                    onClick={() =>
                      commit((prev) => ({
                        ...prev,
                        reminders: {
                          ...prev.reminders,
                          remindAfterSec: opt.value,
                        },
                      }))
                    }
                  >
                    {opt.label}
                  </PillButton>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* Auto-save status bar */}
        <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#121616]/85 px-5 py-3 text-[0.75rem] text-zinc-400">
          <div className="flex items-center gap-2">
            <Dot on />
            <span>
              Changes are <strong className="text-zinc-200">auto-saved</strong>{" "}
              and applied immediately to your active timer &amp; AI analysis.
            </span>
          </div>
          {savedNotice && (
            <span className="font-medium text-accent">Saved</span>
          )}
        </div>
      </div>
    </AppShell>
  );
}

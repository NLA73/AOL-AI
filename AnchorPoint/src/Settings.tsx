import { useEffect, useState, type ReactNode } from "react";
import { AppShell, Dot, GlassCard, ROUND_BTN, type NavKey } from "./Shell";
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
    remindAfterSec: 20,
  },
};

function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <div className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-accent/25 bg-accent/12 text-accent">
        <Dot />
      </div>
      <div>
        <h2 className="text-[0.6875rem] font-semibold leading-tight text-zinc-100">
          {title}
        </h2>
        <p className="text-[0.5312rem] text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? "border-accent/60 bg-accent/80"
          : "border-white/12 bg-white/10"
      }`}
    >
      <span
        className={`size-3 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function PillOption({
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
      className={`cursor-pointer rounded-full border px-2 py-1 text-center text-[0.5625rem] font-semibold transition-colors ${
        active
          ? "border-accent/55 bg-accent/18 text-accent"
          : "border-white/8 bg-white/[0.035] text-zinc-300 hover:bg-white/8"
      }`}
    >
      {children}
    </button>
  );
}

function CheckBoxRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[0.5625rem] transition-colors ${
        checked
          ? "border-accent/35 bg-accent/10 text-zinc-100"
          : "border-white/8 bg-white/[0.03] text-zinc-300 hover:bg-white/6"
      }`}
    >
      <span>{label}</span>
      <span
        className={`grid size-3.5 place-items-center rounded border text-[0.5rem] font-bold ${
          checked
            ? "border-accent bg-accent text-zinc-950"
            : "border-white/25 bg-transparent text-transparent"
        }`}
      >
        ✓
      </span>
    </button>
  );
}

const FOCUS_OPTIONS: FocusLength[] = [15, 25, 35, 45];
const BREAK_OPTIONS: BreakLength[] = [5, 10, 15];

const REMIND_AFTER_OPTIONS_SEC = [10, 20, 30, 60, 120, 300];

const formatRemindAfter = (sec: number) =>
  sec < 60 ? `${sec} sec` : `${Math.round(sec / 60)} min`;

const SENSITIVITY_OPTIONS: {
  key: AttentionSensitivity;
  title: string;
  desc: string;
}[] = [
  { key: "relaxed", title: "Relaxed", desc: "· only long drifts" },
  { key: "balanced", title: "Balanced", desc: "· recommended" },
  { key: "sensitive", title: "Sensitive", desc: "· catches short drifts" },
];

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
}

function deriveInitial(name: string, rawInitial: string): string {
  const cleanInitial = rawInitial.trim().toUpperCase().slice(0, 2);
  if (cleanInitial) return cleanInitial;
  const cleanName = name.trim().toUpperCase();
  return cleanName ? cleanName[0] : "U";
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
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDraft(data);
  }, [data]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(data);

  const handleNameChange = (nextName: string) => {
    setDraft((prev) => {
      const prevAutoInitial = deriveInitial(prev.user.name, "");
      const shouldAutoUpdateInitial =
        !prev.user.initial.trim() ||
        prev.user.initial.trim().toUpperCase() === prevAutoInitial;

      return {
        ...prev,
        user: {
          name: nextName,
          initial: shouldAutoUpdateInitial
            ? deriveInitial(nextName, "")
            : prev.user.initial,
        },
      };
    });
  };

  const handleInitialChange = (raw: string) => {
    const clean = raw.toUpperCase().slice(0, 2);
    setDraft((prev) => ({
      ...prev,
      user: { ...prev.user, initial: clean },
    }));
  };

  const handleAddSite = () => {
    const clean = normalizeDomain(siteInput);
    if (!clean || !clean.includes(".")) return;
    if (draft.distractingSites.sites.includes(clean)) {
      setSiteInput("");
      return;
    }
    setDraft((prev) => ({
      ...prev,
      distractingSites: {
        ...prev.distractingSites,
        sites: [...prev.distractingSites.sites, clean],
      },
    }));
    setSiteInput("");
  };

  const handleRemoveSite = (domain: string) => {
    setDraft((prev) => ({
      ...prev,
      distractingSites: {
        ...prev.distractingSites,
        sites: prev.distractingSites.sites.filter((s) => s !== domain),
      },
    }));
  };

  const handleDiscard = () => {
    setDraft(data);
    setSiteInput("");
  };

  const handleSave = () => {
    const finalized: SettingsData = {
      ...draft,
      user: {
        name: draft.user.name.trim() || "User",
        initial: deriveInitial(draft.user.name, draft.user.initial),
      },
    };
    setDraft(finalized);
    onSave?.(finalized);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const previewUser = {
    name: draft.user.name.trim() || "User",
    initial: deriveInitial(draft.user.name, draft.user.initial),
  };

  return (
    <AppShell
      title="Settings"
      user={previewUser}
      activeNav={activeNav}
      menuOpen={menuOpen}
      onMenuToggle={onMenuToggle}
      onNavigate={onNavigate}
      onDeviceNote={onDeviceNote}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <p className="text-[0.5938rem] text-muted">
          Make AnchorPoint fit your rhythm.
          {savedToast && (
            <span className="ml-2 rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[0.5312rem] text-accent">
              Saved
            </span>
          )}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!isDirty}
            onClick={handleDiscard}
            className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.5625rem] font-semibold text-zinc-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex cursor-pointer items-center gap-1 rounded-full border border-accent/55 bg-accent/20 px-3 py-1 text-[0.5625rem] font-semibold text-accent hover:bg-accent/30"
          >
            <span>✓</span> Save changes
          </button>
        </div>
      </div>

      <main className="grid flex-1 grid-cols-1 gap-2.5 lg:grid-cols-2">
        <div className="flex flex-col gap-2.5">
          {/* User Profile compact */}
          <GlassCard className="flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <SectionHeader
                title="User profile"
                subtitle="Name and badge initial across views"
              />
              <div className="flex items-center gap-1.5">
                <input
                  aria-label="Display name"
                  value={draft.user.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Name"
                  className="w-28 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-[0.5625rem] text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent"
                />
                <input
                  aria-label="Initial"
                  value={draft.user.initial}
                  onChange={(e) => handleInitialChange(e.target.value)}
                  maxLength={2}
                  placeholder="M"
                  className="w-10 rounded-full border border-white/10 bg-black/35 px-2 py-1 text-center text-[0.5625rem] font-semibold uppercase text-zinc-100 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
            </div>
          </GlassCard>

          {/* Focus Timer */}
          <GlassCard className="flex flex-col gap-2.5 p-3">
            <SectionHeader
              title="Focus timer"
              subtitle="Default session and rest durations"
            />

            <div>
              <label className="mb-1 block text-[0.5625rem] font-semibold text-zinc-300">
                Focus length
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {FOCUS_OPTIONS.map((m) => (
                  <PillOption
                    key={m}
                    active={draft.focusLength === m}
                    onClick={() => setDraft((p) => ({ ...p, focusLength: m }))}
                  >
                    {m} min
                  </PillOption>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[0.5625rem] font-semibold text-zinc-300">
                Break length
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {BREAK_OPTIONS.map((m) => (
                  <PillOption
                    key={m}
                    active={draft.breakLength === m}
                    onClick={() => setDraft((p) => ({ ...p, breakLength: m }))}
                  >
                    {m} min
                  </PillOption>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-2">
              <div>
                <b className="block text-[0.5938rem] font-semibold text-zinc-100">
                  Suggest a rest after long sessions
                </b>
                <small className="text-[0.5312rem] text-muted">
                  When you have been focused for a while.
                </small>
              </div>
              <Toggle
                label="Suggest a rest after long sessions"
                checked={draft.suggestRestAfterLongSessions}
                onChange={(v) =>
                  setDraft((p) => ({ ...p, suggestRestAfterLongSessions: v }))
                }
              />
            </div>
          </GlassCard>

          {/* Distracting Sites */}
          <GlassCard className="flex flex-1 flex-col gap-2 p-3">
            <SectionHeader
              title="Distracting sites"
              subtitle="Gentle friction before opening tempting tabs"
            />

            <div className="flex items-center justify-between gap-2">
              <div>
                <b className="block text-[0.5938rem] font-semibold text-zinc-100">
                  Pause for 5 seconds before opening
                </b>
                <small className="text-[0.5312rem] text-muted">
                  A gentle question, never a hard block.
                </small>
              </div>
              <Toggle
                label="Pause for 5 seconds before opening"
                checked={draft.distractingSites.pauseBeforeOpening}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    distractingSites: {
                      ...p.distractingSites,
                      pauseBeforeOpening: v,
                    },
                  }))
                }
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {draft.distractingSites.sites.map((site) => (
                <span
                  key={site}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] py-0.5 pl-2 pr-1 text-[0.5312rem] text-zinc-200"
                >
                  {site}
                  <button
                    type="button"
                    onClick={() => handleRemoveSite(site)}
                    aria-label={`Hapus ${site}`}
                    className={`${ROUND_BTN} size-3.5 text-[0.5rem] text-muted hover:text-zinc-100`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="mt-auto flex gap-1.5">
              <input
                value={siteInput}
                onChange={(e) => setSiteInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddSite()}
                placeholder="Add a site, like reddit.com"
                aria-label="Add a distracting site"
                className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[0.5625rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
              />
              <button
                type="button"
                onClick={handleAddSite}
                className="cursor-pointer rounded-full border border-accent/45 bg-accent/18 px-3 py-1 text-[0.5625rem] font-semibold text-accent hover:bg-accent/28"
              >
                Add
              </button>
            </div>
          </GlassCard>
        </div>

        <div className="flex flex-col gap-2.5">
          {/* Attention Check */}
          <GlassCard className="flex flex-1 flex-col gap-2 p-3">
            <SectionHeader
              title="Attention check"
              subtitle="Optional on-device gaze & posture check"
            />

            <div className="flex items-center justify-between gap-2">
              <div>
                <b className="block text-[0.5938rem] font-semibold text-zinc-100">
                  Use my camera during sessions
                </b>
                <small className="text-[0.5312rem] text-muted">
                  Notices head position and where you look.
                </small>
              </div>
              <Toggle
                label="Use my camera during sessions"
                checked={draft.attentionCheck.useCamera}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    attentionCheck: { ...p.attentionCheck, useCamera: v },
                  }))
                }
              />
            </div>

            <div className={draft.attentionCheck.useCamera ? "" : "opacity-50"}>
              <label className="mb-1 block text-[0.5625rem] font-semibold text-zinc-300">
                Sensitivity
              </label>
              <div className="grid gap-1.5">
                {SENSITIVITY_OPTIONS.map((opt) => {
                  const selected = draft.attentionCheck.sensitivity === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={!draft.attentionCheck.useCamera}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          attentionCheck: {
                            ...p.attentionCheck,
                            sensitivity: opt.key,
                          },
                        }))
                      }
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[0.5625rem] disabled:cursor-not-allowed ${
                        selected
                          ? "border-accent/55 bg-accent/12 text-zinc-100"
                          : "border-white/8 bg-white/[0.025] text-zinc-300 hover:bg-white/6"
                      }`}
                    >
                      <Dot on={selected} />
                      <span>
                        <b className="font-semibold">{opt.title}</b>{" "}
                        <small
                          className={selected ? "text-accent" : "text-muted"}
                        >
                          {opt.desc}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-auto rounded-lg border border-white/8 bg-black/30 px-2.5 py-1.5 text-[0.5rem] leading-snug text-muted">
              Video never leaves this device and is never saved. AnchorPoint
              estimates where you are looking, not how you feel.
            </div>
          </GlassCard>

          {/* Reminders */}
          <GlassCard className="flex flex-col gap-2 p-3">
            <SectionHeader
              title="Reminders"
              subtitle="How AnchorPoint nudges you back on track"
            />

            <div className="flex gap-1.5">
              <CheckBoxRow
                label="Soft chime"
                checked={draft.reminders.softChime}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    reminders: { ...p.reminders, softChime: v },
                  }))
                }
              />
              <CheckBoxRow
                label="Short text message"
                checked={draft.reminders.shortTextMessage}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    reminders: { ...p.reminders, shortTextMessage: v },
                  }))
                }
              />
            </div>

            <div>
              <label className="mb-0.5 block text-[0.5625rem] font-semibold text-zinc-300">
                Remind me after I&apos;ve been distracted for
              </label>
              <small className="mb-1 block text-[0.5312rem] text-muted">
                Each stretch this long counts as one drift.
              </small>
              <div className="grid grid-cols-3 gap-1.5">
                {REMIND_AFTER_OPTIONS_SEC.map((sec) => (
                  <PillOption
                    key={sec}
                    active={draft.reminders.remindAfterSec === sec}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        reminders: { ...p.reminders, remindAfterSec: sec },
                      }))
                    }
                  >
                    {formatRemindAfter(sec)}
                  </PillOption>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-2">
              <div>
                <b className="block text-[0.5938rem] font-semibold text-zinc-100">
                  Start gentle, get firmer only if I keep drifting
                </b>
                <small className="text-[0.5312rem] text-muted">
                  Text first, then sound, then a bigger reminder.
                </small>
              </div>
              <Toggle
                label="Start gentle, get firmer only if I keep drifting"
                checked={draft.reminders.escalateIfDrifting}
                onChange={(v) =>
                  setDraft((p) => ({
                    ...p,
                    reminders: { ...p.reminders, escalateIfDrifting: v },
                  }))
                }
              />
            </div>
          </GlassCard>
        </div>
      </main>
    </AppShell>
  );
}

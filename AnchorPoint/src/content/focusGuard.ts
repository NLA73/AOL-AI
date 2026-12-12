/**
 * Content script — runs on every http(s) page.
 * During a running focus session, shows a 5s "is this on purpose?" pause
 * when a tab on the distracting-sites list is opened / switched to.
 * (Drift nudges themselves are shown in the extension popup window.)
 */
import { hideSitePause, showSitePause } from "../nudge/overlay";
import {
  NUDGE_KEYS,
  type NudgeAction,
  type NudgeActionMessage,
} from "../nudge/types";

const KEYS = {
  timer: "anchorpoint.timer.v1",
  settingsData: "anchorpoint.settingsData.v1",
  tasks: "anchorpoint.todo.tasks.v1",
} as const;

// Keep in sync with the fallback list in App.tsx
const DEFAULT_SITES = [
  "youtube.com",
  "instagram.com",
  "tiktok.com",
  "x.com",
  "reddit.com",
];
const log = (...a: unknown[]) => console.info("[AnchorPoint]", ...a);
const PASS_MS = 10 * 60 * 1000; // "Continue anyway" is remembered per tab for 10 min

interface TimerLike {
  timerRunning?: boolean;
  timerPhase?: string;
  timerMode?: string;
  selectedTaskId?: string;
  targetEndTime?: number | null;
}

const normalizeDomain = (raw: unknown) =>
  String(raw)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];

const hostMatches = (host: string, domains: string[]) => {
  const h = host.toLowerCase().replace(/^www\./, "");
  return domains.some((d) => d && (h === d || h.endsWith(`.${d}`)));
};

const isSessionActive = (t?: TimerLike) =>
  !!t &&
  t.timerRunning === true &&
  t.timerPhase === "focus" &&
  typeof t.targetEndTime === "number" &&
  t.targetEndTime > Date.now();

function sendAction(nudgeId: string, action: NudgeAction, host?: string) {
  const msg: NudgeActionMessage = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    nudgeId,
    action,
    host,
    at: Date.now(),
  };
  try {
    void chrome.storage.local.set({ [NUDGE_KEYS.action]: msg });
  } catch {
    // extension context invalidated
  }
}

/* ----------------------------- site pause gate ---------------------------- */

const passKey = (host: string) => `anchorpoint.pass.${host}`;

function passedRecently(host: string): boolean {
  try {
    const t = Number(sessionStorage.getItem(passKey(host)));
    return Number.isFinite(t) && Date.now() - t < PASS_MS;
  } catch {
    return false;
  }
}

function markPassed(host: string) {
  try {
    sessionStorage.setItem(passKey(host), String(Date.now()));
  } catch {
    // ignore
  }
}

let pauseShown = false;
let checking = false;

async function maybeShowSitePause() {
  if (pauseShown || checking || document.visibilityState !== "visible") return;
  const host = location.hostname;
  if (!host) return;
  if (passedRecently(host)) return log(`pause skipped: ${host} already passed`);

  checking = true;
  try {
    const items = await chrome.storage.local.get([
      KEYS.timer,
      KEYS.settingsData,
      KEYS.tasks,
    ]);
    const timer = items[KEYS.timer] as TimerLike | undefined;
    if (!isSessionActive(timer))
      return log("pause skipped: no running focus session", timer);

    const cfg = (items[KEYS.settingsData] as { distractingSites?: unknown })
      ?.distractingSites as
      | { sites?: unknown; pauseBeforeOpening?: boolean }
      | undefined;
    if (cfg?.pauseBeforeOpening === false)
      return log("pause skipped: setting is off");

    const sites =
      Array.isArray(cfg?.sites) && cfg.sites.length > 0
        ? (cfg.sites as unknown[])
        : DEFAULT_SITES;
    if (!hostMatches(host, sites.map(normalizeDomain)))
      return log(`pause skipped: ${host} not in list`, sites);

    const tasks = items[KEYS.tasks] as
      | { id: string; title: string }[]
      | undefined;
    const taskTitle =
      timer?.timerMode === "task"
        ? tasks?.find((t) => t.id === timer.selectedTaskId)?.title
        : undefined;

    pauseShown = true;
    showSitePause({
      host,
      taskTitle,
      seconds: 5,
      onContinue: () => {
        markPassed(host);
        pauseShown = false;
        sendAction("", "continued", host);
      },
      onBack: () => {
        pauseShown = false;
        sendAction("", "avoided");
        if (history.length > 1) history.back();
        else location.replace("about:blank");
      },
    });
  } catch {
    // storage unavailable
  } finally {
    checking = false;
  }
}

/* --------------------------------- wiring --------------------------------- */

log(`content script loaded on ${location.hostname}`);

try {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

    if (changes[KEYS.timer]) {
      const next = changes[KEYS.timer].newValue as TimerLike | undefined;
      if (isSessionActive(next)) {
        void maybeShowSitePause();
      } else if (pauseShown) {
        hideSitePause();
        pauseShown = false;
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void maybeShowSitePause();
  });

  void maybeShowSitePause();
} catch {
  // not running as an extension
}

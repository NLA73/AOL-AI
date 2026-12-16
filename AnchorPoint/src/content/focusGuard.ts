/**
 * Content script — runs on every http(s) page.
 * During a running focus session, shows a 5s "is this on purpose?" pause
 * when a tab on the distracting-sites list is opened / switched to.
 * (Drift nudges themselves are shown in the extension popup window.)
 */
import { classifyTabActivity, normalizeDomain } from "../ai/tabClassifier";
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

interface TimerLike {
  timerRunning?: boolean;
  timerPhase?: string;
  timerMode?: string;
  selectedTaskId?: string;
  targetEndTime?: number | null;
}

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

let passedThisVisit = false;
let pauseShown = false;
let checking = false;

async function maybeShowSitePause(force = false, forcedTaskTitle?: string) {
  if (isLocalAnchorPointHost()) return;
  if (pauseShown || checking || document.visibilityState !== "visible") return;
  const host = location.hostname;
  if (!host) return;
  if (force) passedThisVisit = false;
  if (!force && passedThisVisit) {
    return log(`pause skipped: ${host} already allowed this visit`);
  }

  checking = true;
  try {
    let taskTitle = forcedTaskTitle;

    if (!force) {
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
          ? (cfg.sites as unknown[]).map((s) => normalizeDomain(String(s)))
          : DEFAULT_SITES;
      const classified = classifyTabActivity({
        url: location.href,
        distractingDomains: sites,
      });
      if (classified.classification !== "distracting")
        return log(`pause skipped: ${host} not distracting`, sites);

      if (!taskTitle) {
        const tasks = items[KEYS.tasks] as
          | { id: string; title: string }[]
          | undefined;
        taskTitle =
          timer?.timerMode === "task"
            ? tasks?.find((t) => t.id === timer.selectedTaskId)?.title
            : undefined;
      }
    } else if (!taskTitle) {
      try {
        const items = await chrome.storage.local.get([KEYS.timer, KEYS.tasks]);
        const timer = items[KEYS.timer] as TimerLike | undefined;
        const tasks = items[KEYS.tasks] as
          | { id: string; title: string }[]
          | undefined;
        taskTitle =
          timer?.timerMode === "task"
            ? tasks?.find((t) => t.id === timer.selectedTaskId)?.title
            : undefined;
      } catch {
        // ignore storage errors on forced warning
      }
    }

    pauseShown = true;
    showSitePause({
      host,
      taskTitle,
      seconds: 5,
      onContinue: () => {
        passedThisVisit = true;
        pauseShown = false;
        sendAction("", "continued", host);
      },
      onBack: () => {
        passedThisVisit = false;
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

/* -------------------------- localhost <-> ext bridge ---------------------- */

const isLocalAnchorPointHost = () =>
  location.hostname === "localhost" || location.hostname === "127.0.0.1";

function setupLocalhostBridge() {
  if (!isLocalAnchorPointHost()) return;

  // Announce presence so AnchorPoint web app knows the extension bridge is active
  window.postMessage(
    { source: "anchorpoint-ext", type: "BRIDGE_READY" },
    window.location.origin,
  );

  // Push initial localStorage timer/settings/tasks from localhost -> chrome.storage.local
  const syncFromLocalStorage = () => {
    try {
      const patch: Record<string, unknown> = {};
      for (const k of [KEYS.timer, KEYS.settingsData, KEYS.tasks]) {
        const raw = window.localStorage.getItem(k);
        if (raw) patch[k] = JSON.parse(raw);
      }
      if (Object.keys(patch).length > 0) {
        void chrome.runtime.sendMessage({
          type: "ANCHORPOINT_SYNC_STORAGE",
          storagePatch: patch,
        });
      }
    } catch {
      // ignore
    }
  };
  syncFromLocalStorage();

  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }
    const data = event.data as
      | {
          source?: string;
          type?: string;
          requestId?: string;
          storagePatch?: Record<string, unknown>;
          title?: string;
          message?: string;
        }
      | undefined;
    if (!data || data.source !== "anchorpoint-app") return;

    if (data.type === "PING_BRIDGE") {
      window.postMessage(
        { source: "anchorpoint-ext", type: "BRIDGE_READY" },
        window.location.origin,
      );
      syncFromLocalStorage();
      return;
    }

    if (data.type === "SYNC_STORAGE" && data.storagePatch) {
      void chrome.runtime
        .sendMessage({
          type: "ANCHORPOINT_SYNC_STORAGE",
          storagePatch: data.storagePatch,
        })
        .catch(() => {});
      return;
    }

    if (data.type === "NOTIFY") {
      void chrome.runtime
        .sendMessage({
          type: "ANCHORPOINT_NOTIFY",
          title: data.title,
          message: data.message,
        })
        .catch(() => {});
      return;
    }

    if (data.type === "SHOW_FULLSCREEN_WARNING") {
      void chrome.runtime
        .sendMessage({
          type: "ANCHORPOINT_SHOW_FULLSCREEN_WARNING",
          title: data.title,
          message: data.message,
        })
        .catch(() => {});
      return;
    }

    if (data.type === "QUERY_ACTIVE_TAB" && data.requestId) {
      chrome.runtime.sendMessage(
        { type: "ANCHORPOINT_GET_ACTIVE_TAB" },
        (res?: { ok?: boolean; url?: string; title?: string }) => {
          void chrome.runtime.lastError;
          window.postMessage(
            {
              source: "anchorpoint-ext",
              type: "ACTIVE_TAB_RESULT",
              requestId: data.requestId,
              ok: Boolean(res?.ok),
              url: res?.url ?? "",
              title: res?.title ?? "",
            },
            window.location.origin,
          );
        },
      );
    }
  });

  // Forward actions clicked on distracting-site overlays back to localhost app
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[NUDGE_KEYS.action]?.newValue) {
      window.postMessage(
        {
          source: "anchorpoint-ext",
          type: "NUDGE_ACTION",
          payload: changes[NUDGE_KEYS.action].newValue,
        },
        window.location.origin,
      );
    }
  });
}

/* --------------------------------- wiring --------------------------------- */

log(`content script loaded on ${location.hostname}`);

try {
  const guardWin = window as unknown as {
    __anchorpointFocusGuardLoaded?: boolean;
  };
  if (!guardWin.__anchorpointFocusGuardLoaded) {
    guardWin.__anchorpointFocusGuardLoaded = true;
    setupLocalhostBridge();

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
      if (document.visibilityState === "hidden") {
        passedThisVisit = false;
        return;
      }
      if (document.visibilityState === "visible") void maybeShowSitePause();
    });

    chrome.runtime.onMessage?.addListener(
      (
        msg: { type?: string; force?: boolean; taskTitle?: string },
        _sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => {
        if (msg?.type === "ANCHORPOINT_SHOW_SITE_PAUSE") {
          void maybeShowSitePause(msg.force ?? true, msg.taskTitle);
          sendResponse({ ok: true });
          return false;
        }
        return false;
      },
    );

    void maybeShowSitePause();
  }
} catch {
  // not running as an extension
}

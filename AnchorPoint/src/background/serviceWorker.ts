/**
 * MV3 Background Service Worker for AnchorPoint.
 * Enables active-tab URL inspection, automatic content-script injection,
 * and full-screen distracting-site warnings for both extension pages and
 * local dev app tabs (localhost / 127.0.0.1) bridged via focusGuard.
 */

interface BridgeMessage {
  type?: string;
  title?: string;
  message?: string;
  taskTitle?: string;
  storagePatch?: Record<string, unknown>;
}

async function showFullscreenWarningOnTab(
  tabId: number,
  payload: { taskTitle?: string },
): Promise<boolean> {
  const messagePayload = {
    type: "ANCHORPOINT_SHOW_SITE_PAUSE",
    force: true,
    taskTitle: payload.taskTitle,
  };

  try {
    await chrome.tabs.sendMessage(tabId, messagePayload);
    return true;
  } catch {
    // Tab was already open before extension reload or script not yet injected
  }

  try {
    if (chrome.scripting?.executeScript) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["focusGuard.js"],
      });
      await chrome.tabs.sendMessage(tabId, messagePayload);
      return true;
    }
  } catch {
    // Non-injectable page (chrome://, chrome web store, etc.)
  }

  return false;
}

chrome.runtime.onInstalled.addListener(() => {
  if (!chrome.scripting?.executeScript) return;
  chrome.tabs
    .query({ url: ["http://*/*", "https://*/*"] })
    .then((tabs) => {
      for (const tab of tabs) {
        if (tab.id != null) {
          void chrome.scripting
            .executeScript({
              target: { tabId: tab.id },
              files: ["focusGuard.js"],
            })
            .catch(() => {});
        }
      }
    })
    .catch(() => {});
});

chrome.runtime.onMessage.addListener(
  (
    msg: BridgeMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => {
    if (!msg || typeof msg !== "object") return false;

    if (msg.type === "ANCHORPOINT_GET_ACTIVE_TAB") {
      chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then((tabs) => {
          const tab = tabs[0];
          sendResponse({
            ok: true,
            url: tab?.url ?? "",
            title: tab?.title ?? "",
          });
        })
        .catch(() => {
          sendResponse({ ok: false, url: "", title: "" });
        });
      return true;
    }

    if (msg.type === "ANCHORPOINT_SYNC_STORAGE" && msg.storagePatch) {
      chrome.storage.local
        .set(msg.storagePatch)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === "ANCHORPOINT_SHOW_FULLSCREEN_WARNING") {
      chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(async (tabs) => {
          const tabId = tabs[0]?.id;
          if (tabId != null) {
            const shownFullscreen = await showFullscreenWarningOnTab(tabId, {
              taskTitle: msg.taskTitle,
            });
            if (shownFullscreen) {
              sendResponse({ ok: true, shownFullscreen: true });
              return;
            }
          }

          try {
            chrome.notifications?.create(
              `anchorpoint-attn-${Date.now()}`,
              {
                type: "basic",
                iconUrl: chrome.runtime.getURL("Logo.png"),
                title: msg.title || "AnchorPoint · Focus Drifted",
                message: msg.message || "Return to your focus session.",
                priority: 2,
              },
              () => void chrome.runtime.lastError,
            );
          } catch {
            // ignore notification errors
          }
          sendResponse({ ok: true, shownFullscreen: false });
        })
        .catch(() => {
          sendResponse({ ok: false, shownFullscreen: false });
        });
      return true;
    }

    if (msg.type === "ANCHORPOINT_NOTIFY") {
      try {
        chrome.notifications?.create(
          `anchorpoint-attn-${Date.now()}`,
          {
            type: "basic",
            iconUrl: chrome.runtime.getURL("Logo.png"),
            title: msg.title || "AnchorPoint · Focus Drifted",
            message: msg.message || "Return to your focus session.",
            priority: 2,
          },
          () => void chrome.runtime.lastError,
        );
      } catch {
        // ignore notification errors
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  },
);

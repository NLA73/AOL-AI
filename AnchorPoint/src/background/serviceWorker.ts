/**
 * MV3 Background Service Worker for AnchorPoint.
 * Enables active-tab URL inspection & notifications for both extension pages
 * and local dev app tabs (localhost / 127.0.0.1) bridged via focusGuard.
 */

interface BridgeMessage {
  type?: string;
  title?: string;
  message?: string;
  storagePatch?: Record<string, unknown>;
}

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

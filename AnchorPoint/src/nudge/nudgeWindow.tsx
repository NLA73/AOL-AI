import { useEffect } from "react";
import { hideNudge, showNudge } from "./overlay";
import {
  NUDGE_KEYS,
  type NudgeActionMessage,
  type NudgePayload,
} from "./types";

/** index.html?nudge=1 → tiny extension popup window that shows one nudge. */
export const isNudgeWindow = () =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("nudge") === "1";

export default function NudgeWindow() {
  useEffect(() => {
    document.title = "AnchorPoint";
    document.documentElement.style.background = "#050a0b";
    document.body.style.cssText = "margin:0;background:#050a0b;overflow:hidden";

    let currentId = "";

    const render = (p: NudgePayload | null | undefined) => {
      if (!p) {
        window.close();
        return;
      }
      currentId = p.id;
      showNudge(
        p,
        (action) => {
          const msg: NudgeActionMessage = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            nudgeId: p.id,
            action,
            at: Date.now(),
          };
          chrome.storage.local.set({ [NUDGE_KEYS.action]: msg }, () =>
            window.close(),
          );
        },
        { embedded: true },
      );
    };

    chrome.storage.local.get(NUDGE_KEYS.nudge, (items) =>
      render(items[NUDGE_KEYS.nudge] as NudgePayload | null),
    );

    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== "local" || !changes[NUDGE_KEYS.nudge]) return;
      const next = changes[NUDGE_KEYS.nudge].newValue as NudgePayload | null;
      if (!next || next.id !== currentId) render(next);
    };
    chrome.storage.onChanged.addListener(onChanged);

    return () => {
      chrome.storage.onChanged.removeListener(onChanged);
      hideNudge();
    };
  }, []);

  return null;
}

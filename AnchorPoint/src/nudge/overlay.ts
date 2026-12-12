import type { NudgeAction, NudgePayload } from "./types";

/**
 * Vanilla DOM + Shadow DOM overlays (dark glass).
 * Used by BOTH the content script (any web page) and the AnchorPoint app tab.
 */

const NUDGE_HOST_ID = "anchorpoint-nudge-host";
const PAUSE_HOST_ID = "anchorpoint-sitepause-host";

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const svg = (inner: string, filled = false) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="${
    filled ? "currentColor" : "none"
  }" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICON = {
  leaf: svg(
    '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.5 5-6.5 2.4-.9 3.5-2.2 4-4.5"/>',
  ),
  bell: svg(
    '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  ),
  warn: svg(
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  ),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  play: svg('<polygon points="6 3 20 12 6 21 6 3"/>', true),
  book: svg(
    '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  ),
  coffee: svg(
    '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  ),
  alarm: svg(
    '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
  ),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', true),
};

const CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0}
.root{position:fixed;inset:0;pointer-events:none;z-index:2147483647;
  font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  color:#e7f4f1;-webkit-font-smoothing:antialiased;line-height:1.35}
svg{display:block}
.card{pointer-events:auto;background:linear-gradient(150deg,rgba(26,40,40,.95),rgba(9,15,15,.97));
  border:1px solid rgba(45,212,191,.28);
  box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.05);
  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);animation:in .28s ease-out}
@keyframes in{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}

.ico{flex:none;display:grid;place-items:center;border-radius:50%;
  background:rgba(45,212,191,.14);border:1px solid rgba(45,212,191,.4);color:#5eead4;
  width:44px;height:44px;font-size:20px}
.ico.amber{background:rgba(245,185,66,.14);border-color:rgba(245,185,66,.45);color:#f5b942;border-radius:14px}
.ico.big{width:54px;height:54px;font-size:26px}
.title{font-weight:700;font-size:15px;display:flex;align-items:center;gap:10px;color:#f1faf8}
.title.big{font-size:20px}
.sub{font-size:13px;color:rgba(231,244,241,.62);margin-top:2px}
.sub b{color:#f1faf8}
.chip{font-size:11px;font-weight:700;color:#5eead4;background:rgba(45,212,191,.14);
  border:1px solid rgba(45,212,191,.4);border-radius:999px;padding:2px 9px}
.row{display:flex;align-items:center;gap:12px}
.grow{flex:1;min-width:0}

.btn{font:inherit;font-weight:600;font-size:13px;cursor:pointer;color:inherit;
  display:inline-flex;align-items:center;justify-content:center;gap:8px;
  border-radius:999px;padding:11px 18px;border:1px solid rgba(255,255,255,.12);
  background:rgba(255,255,255,.05);transition:filter .15s,transform .15s}
.btn:hover:not(:disabled){filter:brightness(1.15)}
.btn:active:not(:disabled){transform:scale(.98)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn.teal{background:rgba(45,212,191,.18);border-color:rgba(45,212,191,.5);color:#5eead4}
.btn.amber{background:#f5b942;border-color:#f5b942;color:#241a02;font-size:15px;padding:15px;
  width:100%;box-shadow:0 6px 24px rgba(245,185,66,.35)}
.btn.dim{color:rgba(231,244,241,.6)}
.btn.wide{width:100%}
.x{pointer-events:auto;font:inherit;cursor:pointer;flex:none;width:34px;height:34px;display:grid;place-items:center;
  border-radius:50%;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:rgba(231,244,241,.75);font-size:15px}
.link{font:inherit;font-size:13px;font-weight:600;cursor:pointer;background:none;border:0;
  color:#f5b942;display:inline-flex;align-items:center;gap:7px}
.link.muted{color:rgba(231,244,241,.55)}

/* embedded in the nudge popup window */
.embed.root{position:static;inset:auto;pointer-events:auto;padding:12px;min-height:100vh;
  display:flex;align-items:center;justify-content:center}
.embed .soft,.embed .gentle,.embed .firm{position:static;width:100%;max-width:none;margin:0;animation:none}
.embed .scrim{position:static;inset:auto;background:none;backdrop-filter:none;-webkit-backdrop-filter:none;
  display:block;width:100%;animation:none}
/* level 1 */
.soft{position:absolute;top:20px;left:0;right:0;margin-inline:auto;width:max-content;
  max-width:calc(100vw - 32px);border-radius:999px;padding:10px 12px;display:flex;align-items:center;gap:14px}
.soft .btn{padding:9px 18px}
/* level 2 */
.gentle{position:absolute;top:20px;right:20px;width:min(400px,calc(100vw - 40px));
  border-radius:24px;padding:18px;display:flex;flex-direction:column;gap:14px}
.gentle .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.gentle .foot{justify-content:space-between;border-top:1px solid rgba(255,255,255,.08);padding-top:12px}
/* level 3 */
.scrim{position:absolute;inset:0;pointer-events:auto;display:grid;place-items:center;
  background:rgba(3,8,8,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:fade .25s ease-out}
@keyframes fade{from{opacity:0}to{opacity:1}}
.firm{width:min(460px,calc(100vw - 32px));border-radius:26px;padding:22px;
  display:flex;flex-direction:column;gap:16px;border-color:rgba(245,185,66,.38);
  box-shadow:0 22px 70px rgba(0,0,0,.6),0 0 60px rgba(245,185,66,.12)}
.firm .between{justify-content:space-between}
.firm .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.badge{font-size:12px;font-weight:700;color:#f5b942;background:rgba(245,185,66,.12);
  border:1px solid rgba(245,185,66,.4);border-radius:999px;padding:5px 12px}
.count{font-size:12px;font-weight:700;color:#f5b942}
/* site pause */
.scrim.full{background:rgba(4,9,9,.84);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.pause{width:min(440px,calc(100vw - 32px));border-radius:28px;padding:32px 28px 24px;
  display:flex;flex-direction:column;gap:12px;text-align:center}
.ring{position:relative;width:120px;height:120px;margin:0 auto 10px}
.ring svg{width:120px;height:120px;font-size:inherit}
.track{fill:none;stroke:rgba(255,255,255,.08);stroke-width:6}
.prog{fill:none;stroke:#2dd4bf;stroke-width:6;stroke-linecap:round;stroke-dasharray:327;stroke-dashoffset:0;
  transform:rotate(-90deg);transform-origin:50% 50%;animation:drain linear forwards}
@keyframes drain{to{stroke-dashoffset:327}}
.num{position:absolute;inset:0;display:grid;place-items:center;font-size:38px;font-weight:700;color:#5eead4}
.hint{font-size:12px;color:rgba(231,244,241,.45);margin-top:4px}
`;

function ensureRoot(hostId: string): ShadowRoot {
  let host = document.getElementById(hostId);
  if (!host) {
    host = document.createElement("div");
    host.id = hostId;
    host.attachShadow({ mode: "open" });
    document.documentElement.appendChild(host);
  }
  return host.shadowRoot as ShadowRoot;
}

/* ------------------------------ drift nudges ------------------------------ */

let softTimer: number | undefined;

export function hideNudge() {
  window.clearTimeout(softTimer);
  document.getElementById(NUDGE_HOST_ID)?.remove();
}

function renderNudge(p: NudgePayload): string {
  if (p.kind === "rest") {
    return `
      <div class="card gentle">
        <div class="row" style="align-items:flex-start">
          <div class="ico">${ICON.coffee}</div>
          <div class="grow">
            <div class="title">${esc(p.title)}</div>
            <div class="sub">${esc(p.body)}</div>
          </div>
          <button class="x" data-a="dismiss" aria-label="Close">${ICON.x}</button>
        </div>
        <div class="two">
          <button class="btn teal" data-a="break">${ICON.coffee} Take 5m break</button>
          <button class="btn" data-a="dismiss">Keep going</button>
        </div>
      </div>`;
  }

  if (p.kind === "camera") {
    return `
      <div class="card gentle">
        <div class="row" style="align-items:flex-start">
          <div class="ico amber">${ICON.warn}</div>
          <div class="grow">
            <div class="title">${esc(p.title)}</div>
            <div class="sub">${esc(p.body)}</div>
          </div>
          <button class="x" data-a="dismiss" aria-label="Close">${ICON.x}</button>
        </div>
        <div class="two">
          <button class="btn teal" data-a="resume">${ICON.play} Try again</button>
          <button class="btn" data-a="end">${ICON.stop} End session</button>
        </div>
      </div>`;
  }

  if (p.level === 1) {
    return `
      <div class="card soft">
        <div class="ico">${ICON.leaf}</div>
        <div class="grow">
          <div class="title">${esc(p.title)}</div>
          <div class="sub">${esc(p.body)}</div>
        </div>
        <button class="btn teal" data-a="dismiss">I'm here</button>
        <button class="x" data-a="dismiss" aria-label="Close">${ICON.x}</button>
      </div>`;
  }

  if (p.level === 2) {
    return `
      <div class="card gentle">
        <div class="row" style="align-items:flex-start">
          <div class="ico amber">${ICON.bell}</div>
          <div class="grow">
            <div class="title">${esc(p.title)} <span class="chip">● ${esc(p.remainingLabel)}</span></div>
            <div class="sub">${esc(p.body)}</div>
          </div>
          <button class="x" data-a="dismiss" aria-label="Close">${ICON.x}</button>
        </div>
        <div class="two">
          <button class="btn teal" data-a="dismiss">${ICON.play} Back to it</button>
          <button class="btn" data-a="studying">${ICON.book} I was studying</button>
        </div>
        <div class="row foot">
          <button class="link" data-a="break">${ICON.coffee} Take a 5m break instead</button>
          <button class="link muted" data-a="snooze">${ICON.alarm} Snooze 5m</button>
        </div>
      </div>`;
  }

  const body = esc(p.body).replace(
    esc(p.remainingLabel),
    `<b>${esc(p.remainingLabel)}</b>`,
  );
  return `
    <div class="scrim">
      <div class="card firm">
        <div class="row between">
          <span class="badge">● Final Warning · Timer Paused</span>
          <span class="count">${p.driftCount} / ${p.maxDrifts} drifts</span>
        </div>
        <div class="row" style="align-items:flex-start">
          <div class="ico amber big">${ICON.warn}</div>
          <div class="grow">
            <div class="title big">${esc(p.title)}</div>
            <div class="sub">${body}</div>
          </div>
        </div>
        <button class="btn amber" data-a="resume">${ICON.play} Resume Focus Now</button>
        <div class="two">
          <button class="btn" data-a="break">${ICON.coffee} Take 5m Break</button>
          <button class="btn dim" data-a="end">${ICON.stop} End Session</button>
        </div>
      </div>
    </div>`;
}

export function showNudge(
  payload: NudgePayload,
  onAction: (action: NudgeAction) => void,
  opts: { embedded?: boolean } = {},
) {
  hideNudge();
  const root = ensureRoot(NUDGE_HOST_ID);
  root.innerHTML = `<style>${CSS}</style><div class="root${opts.embedded ? " embed" : ""}">${renderNudge(payload)}</div>`;

  root.querySelector(".root")?.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el) return;
    const action = el.dataset.a as NudgeAction;
    hideNudge();
    onAction(action);
  });

  // The soft whisper fades away on its own.
  if (payload.level === 1) {
    softTimer = window.setTimeout(() => {
      hideNudge();
      onAction("dismiss");
    }, 15000);
  }
}

/* --------------------- "pause before opening" interstitial ---------------- */

let pauseInterval: number | undefined;

export function hideSitePause() {
  window.clearInterval(pauseInterval);
  document.getElementById(PAUSE_HOST_ID)?.remove();
}

export interface SitePauseOptions {
  host: string;
  taskTitle?: string;
  seconds?: number;
  onContinue: () => void;
  onBack: () => void;
}

export function showSitePause(o: SitePauseOptions) {
  hideSitePause();
  const secs = o.seconds ?? 5;
  const root = ensureRoot(PAUSE_HOST_ID);
  const task = o.taskTitle ? ` on “${esc(o.taskTitle)}”` : "";

  root.innerHTML = `<style>${CSS}</style>
    <div class="root"><div class="scrim full"><div class="card pause">
      <div class="ring">
        <svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/>
        <circle class="prog" cx="60" cy="60" r="52" style="animation-duration:${secs}s"/></svg>
        <span class="num" id="num">${secs}</span>
      </div>
      <div class="title big" style="justify-content:center">Hold on — is this on purpose?</div>
      <div class="sub">You're in a focus session${task}. <b>${esc(o.host)}</b> is on your distracting list.</div>
      <button class="btn teal wide" data-a="back" style="margin-top:10px">Back to focus</button>
      <button class="btn wide" data-a="go" id="go" disabled>Continue in ${secs}s</button>
      <div class="hint">A gentle question, never a hard block.</div>
    </div></div></div>`;

  const num = root.getElementById("num");
  const go = root.getElementById("go") as HTMLButtonElement | null;
  let left = secs;

  pauseInterval = window.setInterval(() => {
    left -= 1;
    if (num) num.textContent = String(Math.max(0, left));
    if (left > 0) {
      if (go) go.textContent = `Continue in ${left}s`;
      return;
    }
    window.clearInterval(pauseInterval);
    if (go) {
      go.disabled = false;
      go.textContent = `Continue to ${o.host}`;
    }
  }, 1000);

  root.querySelector(".root")?.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-a]");
    if (!el || el.disabled) return;
    hideSitePause();
    if (el.dataset.a === "go") o.onContinue();
    else o.onBack();
  });
}

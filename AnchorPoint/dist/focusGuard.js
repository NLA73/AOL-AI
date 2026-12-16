(function(){var e=`docs.google.com,drive.google.com,sheets.google.com,slides.google.com,classroom.google.com,scholar.google.com,books.google.com,keep.google.com,calendar.google.com,colab.research.google.com,office.com,onedrive.live.com,notion.so,notion.site,obsidian.md,overleaf.com,coda.io,miro.com,figma.com,canva.com,grammarly.com,deepl.com,translate.google.com,quillbot.com,wikipedia.org,wikimedia.org,wikibooks.org,khanacademy.org,coursera.org,edx.org,udemy.com,codecademy.com,brilliant.org,arxiv.org,ncbi.nlm.nih.gov,ieee.org,acm.org,sciencedirect.com,springer.com,researchgate.net,jstor.org,academia.edu,quizlet.com,ankiweb.net,wolframalpha.com,desmos.com,geogebra.org,github.com,gitlab.com,bitbucket.org,stackoverflow.com,stackexchange.com,developer.mozilla.org,npmjs.com,pypi.org,react.dev,typescriptlang.org,vite.dev,tailwindcss.com,supabase.com,vercel.com,codepen.io,codesandbox.io,replit.com,kaggle.com,leetcode.com,hackerrank.com,w3schools.com,geeksforgeeks.org,chatgpt.com,chat.openai.com,claude.ai,gemini.google.com,perplexity.ai,copilot.microsoft.com,localhost,127.0.0.1`.split(`,`),t=`instagram.com,tiktok.com,facebook.com,fb.com,messenger.com,x.com,twitter.com,threads.net,snapchat.com,reddit.com,pinterest.com,tumblr.com,9gag.com,twitch.tv,kick.com,netflix.com,disneyplus.com,primevideo.com,viu.com,vidio.com,wetv.vip,iq.com,bilibili.tv,roblox.com,steampowered.com,epicgames.com`.split(`,`);function n(e){return e.trim().toLowerCase().replace(/^https?:\/\//,``).replace(/^www\./,``).split(`/`)[0].split(`?`)[0].split(`#`)[0].split(`:`)[0]}function r(e){let t=e.trim();if(!t)return null;let r=t.toLowerCase();if(r.startsWith(`chrome://`)||r.startsWith(`chrome-extension://`)||r.startsWith(`edge://`)||r.startsWith(`about:`)||r.startsWith(`devtools://`)||r.startsWith(`file://`))return null;try{let e=/^https?:\/\//i.test(t)?t:`https://${t}`;return new URL(e).hostname.toLowerCase().replace(/^www\./,``)||null}catch{return n(t)||null}}function i(e,t){let r=e.toLowerCase().replace(/^www\./,``),i=n(t);return!r||!i?!1:r===i||r.endsWith(`.${i}`)}function a(a){let o=a.url?.trim()??``;if(!o)return{classification:`neutral`,domain:null,reasonLabel:null};let s=o.toLowerCase();if(s.startsWith(`chrome://`)||s.startsWith(`chrome-extension://`)||s.startsWith(`edge://`)||s.startsWith(`about:`)||s.startsWith(`file://`)||s.endsWith(`.pdf`))return{classification:`productive`,domain:null,reasonLabel:null};let c=r(o);return c?(a.distractingDomains??[]).map(n).filter(Boolean).find(e=>i(c,e))?{classification:`distracting`,domain:c,reasonLabel:c}:[...e,...a.productiveDomains??[]].some(e=>i(c,e))?{classification:`productive`,domain:c,reasonLabel:null}:t.find(e=>i(c,e))?{classification:`distracting`,domain:c,reasonLabel:c}:{classification:`neutral`,domain:c,reasonLabel:null}:{classification:`neutral`,domain:null,reasonLabel:null}}var o=`anchorpoint-sitepause-host`,s=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`),c=(e,t=!1)=>`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="${t?`currentColor`:`none`}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`;c(`<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.5 5-6.5 2.4-.9 3.5-2.2 4-4.5"/>`),c(`<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`),c(`<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>`),c(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`),c(`<polygon points="6 3 20 12 6 21 6 3"/>`,!0),c(`<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>`),c(`<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>`),c(`<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>`),c(`<rect x="6" y="6" width="12" height="12" rx="2"/>`,!0);var l=`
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
`;function u(e){let t=document.getElementById(e);return t||(t=document.createElement(`div`),t.id=e,t.attachShadow({mode:`open`}),document.documentElement.appendChild(t)),t.shadowRoot}var d;function f(){window.clearInterval(d),document.getElementById(o)?.remove()}function p(e){f();let t=e.seconds??5,n=u(o);n.innerHTML=`<style>${l}</style>
    <div class="root"><div class="scrim full"><div class="card pause">
      <div class="ring">
        <svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/>
        <circle class="prog" cx="60" cy="60" r="52" style="animation-duration:${t}s"/></svg>
        <span class="num" id="num">${t}</span>
      </div>
      <div class="title big" style="justify-content:center">Hold on — is this on purpose?</div>
      <div class="sub">You're in a focus session${e.taskTitle?` on “${s(e.taskTitle)}”`:``}. <b>${s(e.host)}</b> is on your distracting list.</div>
      <button class="btn teal wide" data-a="back" style="margin-top:10px">Back to focus</button>
      <button class="btn wide" data-a="go" id="go" disabled>Continue in ${t}s</button>
      <div class="hint">A gentle question, never a hard block.</div>
    </div></div></div>`;let r=n.getElementById(`num`),i=n.getElementById(`go`),a=t;d=window.setInterval(()=>{--a,r&&(r.textContent=String(Math.max(0,a))),a>0?i&&(i.textContent=`Continue in ${a}s`):(window.clearInterval(d),i&&(i.disabled=!1,i.textContent=`Continue to ${e.host}`))},1e3),n.querySelector(`.root`)?.addEventListener(`click`,t=>{let n=t.target.closest(`[data-a]`);n&&!n.disabled&&(f(),n.dataset.a===`go`?e.onContinue():e.onBack())})}var m={nudge:`anchorpoint.nudge.v1`,action:`anchorpoint.nudgeAction.v1`},h={timer:`anchorpoint.timer.v1`,settingsData:`anchorpoint.settingsData.v1`,tasks:`anchorpoint.todo.tasks.v1`},g=[`youtube.com`,`instagram.com`,`tiktok.com`,`x.com`,`reddit.com`],_=(...e)=>console.info(`[AnchorPoint]`,...e),v=e=>!!e&&e.timerRunning===!0&&e.timerPhase===`focus`&&typeof e.targetEndTime==`number`&&e.targetEndTime>Date.now();function y(e,t,n){let r={id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,nudgeId:e,action:t,host:n,at:Date.now()};try{chrome.storage.local.set({[m.action]:r})}catch{}}var b=!1,x=!1,S=!1;async function C(e=!1,t){if(w()||x||S||document.visibilityState!==`visible`)return;let r=location.hostname;if(r){if(e&&(b=!1),!e&&b)return _(`pause skipped: ${r} already allowed this visit`);S=!0;try{let i=t;if(!e){let e=await chrome.storage.local.get([h.timer,h.settingsData,h.tasks]),t=e[h.timer];if(!v(t))return _(`pause skipped: no running focus session`,t);let o=e[h.settingsData]?.distractingSites;if(o?.pauseBeforeOpening===!1)return _(`pause skipped: setting is off`);let s=Array.isArray(o?.sites)&&o.sites.length>0?o.sites.map(e=>n(String(e))):g;if(a({url:location.href,distractingDomains:s}).classification!==`distracting`)return _(`pause skipped: ${r} not distracting`,s);if(!i){let n=e[h.tasks];i=t?.timerMode===`task`?n?.find(e=>e.id===t.selectedTaskId)?.title:void 0}}else if(!i)try{let e=await chrome.storage.local.get([h.timer,h.tasks]),t=e[h.timer],n=e[h.tasks];i=t?.timerMode===`task`?n?.find(e=>e.id===t.selectedTaskId)?.title:void 0}catch{}x=!0,p({host:r,taskTitle:i,seconds:5,onContinue:()=>{b=!0,x=!1,y(``,`continued`,r)},onBack:()=>{b=!1,x=!1,y(``,`avoided`),history.length>1?history.back():location.replace(`about:blank`)}})}catch{}finally{S=!1}}}var w=()=>location.hostname===`localhost`||location.hostname===`127.0.0.1`;function T(){if(!w())return;window.postMessage({source:`anchorpoint-ext`,type:`BRIDGE_READY`},window.location.origin);let e=()=>{try{let e={};for(let t of[h.timer,h.settingsData,h.tasks]){let n=window.localStorage.getItem(t);n&&(e[t]=JSON.parse(n))}Object.keys(e).length>0&&chrome.runtime.sendMessage({type:`ANCHORPOINT_SYNC_STORAGE`,storagePatch:e})}catch{}};e(),window.addEventListener(`message`,t=>{if(t.source!==window||t.origin!==window.location.origin)return;let n=t.data;n&&n.source===`anchorpoint-app`&&(n.type===`PING_BRIDGE`?(window.postMessage({source:`anchorpoint-ext`,type:`BRIDGE_READY`},window.location.origin),e()):n.type===`SYNC_STORAGE`&&n.storagePatch?chrome.runtime.sendMessage({type:`ANCHORPOINT_SYNC_STORAGE`,storagePatch:n.storagePatch}).catch(()=>{}):n.type===`NOTIFY`?chrome.runtime.sendMessage({type:`ANCHORPOINT_NOTIFY`,title:n.title,message:n.message}).catch(()=>{}):n.type===`SHOW_FULLSCREEN_WARNING`?chrome.runtime.sendMessage({type:`ANCHORPOINT_SHOW_FULLSCREEN_WARNING`,title:n.title,message:n.message}).catch(()=>{}):n.type===`QUERY_ACTIVE_TAB`&&n.requestId&&chrome.runtime.sendMessage({type:`ANCHORPOINT_GET_ACTIVE_TAB`},e=>{chrome.runtime.lastError,window.postMessage({source:`anchorpoint-ext`,type:`ACTIVE_TAB_RESULT`,requestId:n.requestId,ok:!!e?.ok,url:e?.url??``,title:e?.title??``},window.location.origin)}))}),chrome.storage.onChanged.addListener((e,t)=>{t===`local`&&e[m.action]?.newValue&&window.postMessage({source:`anchorpoint-ext`,type:`NUDGE_ACTION`,payload:e[m.action].newValue},window.location.origin)})}_(`content script loaded on ${location.hostname}`);try{let e=window;e.__anchorpointFocusGuardLoaded||(e.__anchorpointFocusGuardLoaded=!0,T(),chrome.storage.onChanged.addListener((e,t)=>{t===`local`&&e[h.timer]&&(v(e[h.timer].newValue)?C():x&&=(f(),!1))}),document.addEventListener(`visibilitychange`,()=>{document.visibilityState===`hidden`?b=!1:document.visibilityState===`visible`&&C()}),chrome.runtime.onMessage?.addListener((e,t,n)=>(e?.type===`ANCHORPOINT_SHOW_SITE_PAUSE`&&(C(e.force??!0,e.taskTitle),n({ok:!0})),!1)),C())}catch{}})();
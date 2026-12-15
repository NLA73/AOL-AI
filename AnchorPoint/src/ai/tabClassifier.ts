export type TabClassification = "distracting" | "productive" | "neutral";

export interface TabClassificationResult {
  classification: TabClassification;
  domain: string | null;
  reasonLabel: string | null;
}

/**
 * Situs produktif / belajar yang tidak dianggap distraksi
 * kecuali jika user secara eksplisit memasukkannya ke daftar distractingSites di Settings.
 */
export const DEFAULT_PRODUCTIVE_DOMAINS: readonly string[] = [
  // Docs, Drive, Office & Catatan
  "docs.google.com",
  "drive.google.com",
  "sheets.google.com",
  "slides.google.com",
  "classroom.google.com",
  "scholar.google.com",
  "books.google.com",
  "keep.google.com",
  "calendar.google.com",
  "colab.research.google.com",
  "office.com",
  "onedrive.live.com",
  "notion.so",
  "notion.site",
  "obsidian.md",
  "overleaf.com",
  "coda.io",
  "miro.com",
  "figma.com",
  "canva.com",
  "grammarly.com",
  "deepl.com",
  "translate.google.com",
  "quillbot.com",
  // Riset, Referensi & Pembelajaran
  "wikipedia.org",
  "wikimedia.org",
  "wikibooks.org",
  "khanacademy.org",
  "coursera.org",
  "edx.org",
  "udemy.com",
  "codecademy.com",
  "brilliant.org",
  "arxiv.org",
  "ncbi.nlm.nih.gov",
  "ieee.org",
  "acm.org",
  "sciencedirect.com",
  "springer.com",
  "researchgate.net",
  "jstor.org",
  "academia.edu",
  "quizlet.com",
  "ankiweb.net",
  "wolframalpha.com",
  "desmos.com",
  "geogebra.org",
  // Pemrograman & Dokumentasi Teknis
  "github.com",
  "gitlab.com",
  "bitbucket.org",
  "stackoverflow.com",
  "stackexchange.com",
  "developer.mozilla.org",
  "npmjs.com",
  "pypi.org",
  "react.dev",
  "typescriptlang.org",
  "vite.dev",
  "tailwindcss.com",
  "supabase.com",
  "vercel.com",
  "codepen.io",
  "codesandbox.io",
  "replit.com",
  "kaggle.com",
  "leetcode.com",
  "hackerrank.com",
  "w3schools.com",
  "geeksforgeeks.org",
  // AI Study Assistants
  "chatgpt.com",
  "chat.openai.com",
  "claude.ai",
  "gemini.google.com",
  "perplexity.ai",
  "copilot.microsoft.com",
  // Local dev
  "localhost",
  "127.0.0.1",
];

/**
 * Situs media sosial & hiburan yang memicu peringatan distraksi secara default.
 * (Situs seperti youtube.com dikontrol melalui daftar distractingDomains dari Settings
 *  agar user bisa menghapusnya jika memakai YouTube untuk belajar.)
 */
export const DEFAULT_SOCIAL_DISTRACTING_DOMAINS: readonly string[] = [
  "instagram.com",
  "tiktok.com",
  "facebook.com",
  "fb.com",
  "messenger.com",
  "x.com",
  "twitter.com",
  "threads.net",
  "snapchat.com",
  "reddit.com",
  "pinterest.com",
  "tumblr.com",
  "9gag.com",
  "twitch.tv",
  "kick.com",
  "netflix.com",
  "disneyplus.com",
  "primevideo.com",
  "viu.com",
  "vidio.com",
  "wetv.vip",
  "iq.com",
  "bilibili.tv",
  "roblox.com",
  "steampowered.com",
  "epicgames.com",
];

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0]
    .split("#")[0]
    .split(":")[0];
}

export function extractHostname(urlOrDomain: string): string | null {
  const trimmed = urlOrDomain.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("chrome://") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("about:") ||
    lower.startsWith("devtools://") ||
    lower.startsWith("file://")
  ) {
    return null;
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return host || null;
  } catch {
    const cleaned = normalizeDomain(trimmed);
    return cleaned || null;
  }
}

export function hostMatchesDomain(host: string, domain: string): boolean {
  const cleanHost = host.toLowerCase().replace(/^www\./, "");
  const cleanDomain = normalizeDomain(domain);
  if (!cleanHost || !cleanDomain) return false;
  return cleanHost === cleanDomain || cleanHost.endsWith(`.${cleanDomain}`);
}

export function classifyTabActivity(params: {
  url?: string;
  title?: string;
  distractingDomains?: string[];
  productiveDomains?: string[];
}): TabClassificationResult {
  const rawUrl = params.url?.trim() ?? "";
  if (!rawUrl) {
    return { classification: "neutral", domain: null, reasonLabel: null };
  }

  const lowerUrl = rawUrl.toLowerCase();
  // Halaman internal browser, ekstensi, atau PDF lokal bukan distraksi
  if (
    lowerUrl.startsWith("chrome://") ||
    lowerUrl.startsWith("chrome-extension://") ||
    lowerUrl.startsWith("edge://") ||
    lowerUrl.startsWith("about:") ||
    lowerUrl.startsWith("file://") ||
    lowerUrl.endsWith(".pdf")
  ) {
    return { classification: "productive", domain: null, reasonLabel: null };
  }

  const host = extractHostname(rawUrl);
  if (!host) {
    return { classification: "neutral", domain: null, reasonLabel: null };
  }

  const userDistracting = (params.distractingDomains ?? [])
    .map(normalizeDomain)
    .filter(Boolean);

  // 1. Cek daftar distractingDomains yang dikonfigurasi user di Settings (prioritas tertinggi)
  const matchedUserDistracting = userDistracting.find((d) =>
    hostMatchesDomain(host, d),
  );
  if (matchedUserDistracting) {
    return {
      classification: "distracting",
      domain: host,
      reasonLabel: host,
    };
  }

  // 2. Cek daftar situs produktif / belajar
  const productiveList = [
    ...DEFAULT_PRODUCTIVE_DOMAINS,
    ...(params.productiveDomains ?? []),
  ];
  const isProductive = productiveList.some((d) => hostMatchesDomain(host, d));
  if (isProductive) {
    return {
      classification: "productive",
      domain: host,
      reasonLabel: null,
    };
  }

  // 3. Cek daftar media sosial & hiburan default
  const matchedSocial = DEFAULT_SOCIAL_DISTRACTING_DOMAINS.find((d) =>
    hostMatchesDomain(host, d),
  );
  if (matchedSocial) {
    return {
      classification: "distracting",
      domain: host,
      reasonLabel: host,
    };
  }

  // 4. Tab lain yang tidak termasuk media sosial/daftar distraksi dianggap aman (tidak memicu warning)
  return {
    classification: "neutral",
    domain: host,
    reasonLabel: null,
  };
}

/**
 * Mengambil URL & judul tab aktif saat ini:
 * - Langsung lewat `chrome.tabs.query` jika berjalan di halaman ekstensi
 * - Melalui bridge `focusGuard` jika berjalan di localhost saat ekstensi terpasang
 */
export async function queryActiveTabContext(
  bridgeActive: boolean,
): Promise<{ url: string; title: string; canInspect: boolean }> {
  if (typeof chrome !== "undefined" && chrome.tabs?.query) {
    try {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      const tab = tabs[0];
      return {
        url: tab?.url ?? "",
        title: tab?.title ?? "",
        canInspect: true,
      };
    } catch {
      // fall through
    }
  }

  if (bridgeActive && typeof window !== "undefined") {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      let settled = false;
      const timerId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onMessage);
        resolve({ url: "", title: "", canInspect: false });
      }, 450);

      const onMessage = (event: MessageEvent) => {
        if (event.source !== window || event.origin !== window.location.origin) {
          return;
        }
        const data = event.data as
          | {
              source?: string;
              type?: string;
              requestId?: string;
              ok?: boolean;
              url?: string;
              title?: string;
            }
          | undefined;
        if (
          !data ||
          data.source !== "anchorpoint-ext" ||
          data.type !== "ACTIVE_TAB_RESULT" ||
          data.requestId !== requestId
        ) {
          return;
        }
        if (settled) return;
        settled = true;
        window.clearTimeout(timerId);
        window.removeEventListener("message", onMessage);
        resolve({
          url: data.url ?? "",
          title: data.title ?? "",
          canInspect: Boolean(data.ok),
        });
      };

      window.addEventListener("message", onMessage);
      window.postMessage(
        {
          source: "anchorpoint-app",
          type: "QUERY_ACTIVE_TAB",
          requestId,
        },
        window.location.origin,
      );
    });
  }

  return {
    url: typeof window !== "undefined" ? window.location.href : "",
    title: typeof document !== "undefined" ? document.title : "",
    canInspect: false,
  };
}

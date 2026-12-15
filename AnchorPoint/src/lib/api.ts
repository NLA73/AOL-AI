import type { AiAnalysisSample } from "../ai/focusTelemetry";
import type { InsightRange, InsightsData } from "../Insights";
import type { SettingsData } from "../Settings";
import type { TodoFilterCategory, TodoTaskItem } from "../TodoList";

export const AUTH_SESSION_STORAGE_KEY = "anchorpoint.auth.session.v1";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

const DEFAULT_API_BASE_URL = "https://anchorpoint-backend.vercel.app";

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_URL;
  if (!raw || typeof raw !== "string" || !raw.trim()) {
    return DEFAULT_API_BASE_URL;
  }
  return raw.trim().replace(/\/+$/, "");
}

// --- Backend contract types matching frontend/backend/src ---

export type PlanTier = "free" | "pro";

export interface AuthUserSummary {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  token_type?: string;
  user?: AuthUserSummary | null;
}

export interface AuthResponse {
  user: AuthUserSummary | null;
  session: AuthSession | null;
}

export interface ProfileResponse {
  id: string;
  email: string | null;
  name: string;
  initial: string;
  plan_tier: PlanTier;
  billing_customer_id: string | null;
  plan_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BillingEntitlements {
  plan_tier: PlanTier;
  isPro: boolean;
  plan_expires_at: string | null;
  features: {
    cloudSync: boolean;
    basicInsights: boolean;
    insightsExport: boolean;
    extendedRetention: boolean;
  };
}

export interface TelemetrySamplePayload extends AiAnalysisSample {
  session_id?: string | null;
  task_id?: string | null;
  event_type?: string | null;
  domain?: string | null;
  user_feedback?: string | null;
  metadata?: Record<string, unknown>;
}

export interface TelemetryBatchResult {
  inserted: number;
  skipped: number;
  total: number;
}

export interface InsightsExportResponse {
  exportedAt: string;
  range: InsightRange;
  sampleCount: number;
  insights: InsightsData;
  samples: TelemetrySamplePayload[];
}

export interface PartialSettingsPayload {
  user?: Partial<SettingsData["user"]>;
  focusLength?: SettingsData["focusLength"];
  breakLength?: SettingsData["breakLength"];
  suggestRestAfterLongSessions?: boolean;
  restAfterMinutes?: number;
  attentionCheck?: Partial<SettingsData["attentionCheck"]>;
  distractingSites?: Partial<SettingsData["distractingSites"]>;
  reminders?: Partial<SettingsData["reminders"]>;
}

export interface ListTasksQuery {
  filter?: TodoFilterCategory;
  todayIso?: string;
  date?: string;
  done?: boolean;
  search?: string;
  sort?: "asc" | "desc";
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// --- Session persistence (localStorage + chrome.storage.local) ---

type SessionListener = (session: AuthSession | null) => void;
const sessionListeners = new Set<SessionListener>();
let inMemorySession: AuthSession | null | undefined;
let refreshInFlight: Promise<AuthSession | null> | null = null;

function notifySessionListeners(session: AuthSession | null) {
  for (const listener of sessionListeners) {
    try {
      listener(session);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeAuthSession(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function readStoredSession(): AuthSession | null {
  if (inMemorySession !== undefined) {
    return inMemorySession;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) {
      inMemorySession = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession> | null;
    if (parsed && typeof parsed.access_token === "string" && parsed.access_token) {
      inMemorySession = {
        access_token: parsed.access_token,
        refresh_token: parsed.refresh_token ?? "",
        expires_at: parsed.expires_at,
        token_type: parsed.token_type,
        user: parsed.user ?? null,
      };
      return inMemorySession;
    }
  } catch {
    // ignore storage errors
  }
  inMemorySession = null;
  return null;
}

export async function loadStoredSessionAsync(): Promise<AuthSession | null> {
  const local = readStoredSession();
  if (local) return local;

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    return new Promise<AuthSession | null>((resolve) => {
      try {
        chrome.storage.local.get(
          AUTH_SESSION_STORAGE_KEY,
          (items: Record<string, unknown>) => {
            if (chrome.runtime?.lastError || !items) {
              resolve(null);
              return;
            }
            const stored = items[AUTH_SESSION_STORAGE_KEY] as
              | Partial<AuthSession>
              | undefined;
            if (
              stored &&
              typeof stored.access_token === "string" &&
              stored.access_token
            ) {
              const session: AuthSession = {
                access_token: stored.access_token,
                refresh_token: stored.refresh_token ?? "",
                expires_at: stored.expires_at,
                token_type: stored.token_type,
                user: stored.user ?? null,
              };
              inMemorySession = session;
              try {
                window.localStorage.setItem(
                  AUTH_SESSION_STORAGE_KEY,
                  JSON.stringify(session),
                );
              } catch {
                // ignore
              }
              resolve(session);
              return;
            }
            resolve(null);
          },
        );
      } catch {
        resolve(null);
      }
    });
  }

  return null;
}

export function syncInMemorySession(
  session: AuthSession | null,
  options?: { syncLocalStorage?: boolean },
): void {
  const normalized: AuthSession | null =
    session && typeof session.access_token === "string" && session.access_token
      ? {
          access_token: session.access_token,
          refresh_token: session.refresh_token ?? "",
          expires_at: session.expires_at,
          token_type: session.token_type,
          user: session.user ?? null,
        }
      : null;

  if (
    inMemorySession !== undefined &&
    inMemorySession?.access_token === normalized?.access_token &&
    inMemorySession?.refresh_token === normalized?.refresh_token &&
    inMemorySession?.expires_at === normalized?.expires_at
  ) {
    return;
  }

  inMemorySession = normalized;

  if (options?.syncLocalStorage) {
    try {
      if (normalized) {
        window.localStorage.setItem(
          AUTH_SESSION_STORAGE_KEY,
          JSON.stringify(normalized),
        );
      } else {
        window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  notifySessionListeners(normalized);
}

export function persistSession(session: AuthSession | null): void {
  inMemorySession = session;
  try {
    if (session) {
      window.localStorage.setItem(
        AUTH_SESSION_STORAGE_KEY,
        JSON.stringify(session),
      );
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [AUTH_SESSION_STORAGE_KEY]: session });
      }
    } else {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.remove(AUTH_SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  notifySessionListeners(session);
}

export function getAccessToken(): string | null {
  return readStoredSession()?.access_token ?? null;
}

// --- Core fetch wrapper ---

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Set false for public endpoints that do not require Authorization header. */
  auth?: boolean;
  /** Override the Authorization Bearer token for a single request. */
  token?: string | null;
  /** Internal flag preventing recursive refresh loops. */
  _retried?: boolean;
}

async function parseErrorBody(res: Response): Promise<ApiError> {
  let code = `HTTP_${res.status}`;
  let message = res.statusText || `Request failed with status ${res.status}`;
  let details: unknown;

  try {
    const data = (await res.json()) as {
      error?: { code?: string; message?: string; details?: unknown };
      message?: string;
    };
    if (data?.error) {
      if (data.error.code) code = data.error.code;
      if (data.error.message) message = data.error.message;
      if (data.error.details !== undefined) details = data.error.details;
    } else if (typeof data?.message === "string") {
      message = data.message;
    }
  } catch {
    // non-JSON response body
  }

  return new ApiError(res.status, code, message, details);
}

async function tryRefreshSession(): Promise<AuthSession | null> {
  if (refreshInFlight) return refreshInFlight;

  const current = readStoredSession();
  if (!current?.refresh_token) {
    persistSession(null);
    return null;
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current.refresh_token }),
      });

      if (!res.ok) {
        persistSession(null);
        return null;
      }

      const data = (await res.json()) as AuthResponse;
      if (!data.session?.access_token) {
        persistSession(null);
        return null;
      }

      const nextSession: AuthSession = {
        ...data.session,
        user: data.user ?? data.session.user ?? current.user ?? null,
      };
      persistSession(nextSession);
      return nextSession;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    body,
    auth = true,
    token,
    headers: customHeaders,
    _retried = false,
    ...rest
  } = options;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers = new Headers(customHeaders);
  if (body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const resolvedToken =
    token !== undefined ? token : auth ? getAccessToken() : null;
  if (auth && resolvedToken) {
    headers.set("Authorization", `Bearer ${resolvedToken}`);
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (
    res.status === 401 &&
    auth &&
    !_retried &&
    token === undefined &&
    normalizedPath !== "/api/auth/refresh"
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed?.access_token) {
      return apiFetch<T>(normalizedPath, {
        ...options,
        token: refreshed.access_token,
        _retried: true,
      });
    }
  }

  if (!res.ok) {
    throw await parseErrorBody(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return (await res.text()) as unknown as T;
  }

  return (await res.json()) as T;
}

// --- Auth endpoints (/api/auth/*) ---

export async function authSignup(payload: {
  email: string;
  password: string;
  name?: string;
}): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>("/api/auth/signup", {
    method: "POST",
    auth: false,
    body: payload,
  });
  if (res.session?.access_token) {
    persistSession({
      ...res.session,
      user: res.user ?? res.session.user ?? null,
    });
  }
  return res;
}

export async function authLogin(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>("/api/auth/login", {
    method: "POST",
    auth: false,
    body: payload,
  });
  if (res.session?.access_token) {
    persistSession({
      ...res.session,
      user: res.user ?? res.session.user ?? null,
    });
  }
  return res;
}

export async function authLogout(): Promise<void> {
  try {
    if (getAccessToken()) {
      await apiFetch<void>("/api/auth/logout", { method: "POST" });
    }
  } catch {
    // clear local session even if remote logout fails
  } finally {
    persistSession(null);
  }
}

// --- Profile endpoints (/api/me) ---

export function fetchMe(): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>("/api/me", { method: "GET" });
}

export function patchMe(patch: {
  name?: string;
  initial?: string;
}): Promise<ProfileResponse> {
  return apiFetch<ProfileResponse>("/api/me", {
    method: "PATCH",
    body: patch,
  });
}

// --- Billing endpoints (/api/billing/*) ---

export function fetchBillingEntitlements(): Promise<BillingEntitlements> {
  return apiFetch<BillingEntitlements>("/api/billing/entitlements", {
    method: "GET",
  });
}

// --- Tasks CRUD endpoints (/api/tasks) ---

export function fetchTasks(query?: ListTasksQuery): Promise<TodoTaskItem[]> {
  const params = new URLSearchParams();
  if (query?.filter) params.set("filter", query.filter);
  if (query?.todayIso) params.set("todayIso", query.todayIso);
  if (query?.date) params.set("date", query.date);
  if (query?.done !== undefined) params.set("done", String(query.done));
  if (query?.search) params.set("search", query.search);
  if (query?.sort) params.set("sort", query.sort);

  const qs = params.toString();
  return apiFetch<TodoTaskItem[]>(`/api/tasks${qs ? `?${qs}` : ""}`, {
    method: "GET",
  });
}

export function createTaskApi(
  task: Omit<TodoTaskItem, "id"> & { id?: string },
): Promise<TodoTaskItem> {
  const payload: Record<string, unknown> = {
    title: task.title,
    date: task.date,
    startTime: task.startTime,
    endTime: task.endTime,
    focusMinutes: task.focusMinutes,
    breakMinutes: task.breakMinutes,
    notifyWhenDistracted: task.notifyWhenDistracted,
    done: Boolean(task.done),
  };

  if (isUuid(task.id)) payload.id = task.id;
  if (task.description !== undefined) payload.description = task.description;
  if (task.coverImage !== undefined) payload.coverImage = task.coverImage;

  return apiFetch<TodoTaskItem>("/api/tasks", {
    method: "POST",
    body: payload,
  });
}

export function replaceTaskApi(
  id: string,
  task: Omit<TodoTaskItem, "id">,
): Promise<TodoTaskItem> {
  return apiFetch<TodoTaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: {
      title: task.title,
      date: task.date,
      startTime: task.startTime,
      endTime: task.endTime,
      focusMinutes: task.focusMinutes,
      breakMinutes: task.breakMinutes,
      notifyWhenDistracted: task.notifyWhenDistracted,
      description: task.description ?? null,
      done: Boolean(task.done),
      coverImage: task.coverImage ?? null,
    },
  });
}

export function patchTaskApi(
  id: string,
  patch: Partial<Omit<TodoTaskItem, "id">>,
): Promise<TodoTaskItem> {
  return apiFetch<TodoTaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
  });
}

export function deleteTaskApi(id: string): Promise<void> {
  return apiFetch<void>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// --- Settings endpoints (/api/settings) ---

export function fetchSettingsApi(): Promise<SettingsData> {
  return apiFetch<SettingsData>("/api/settings", { method: "GET" });
}

export function putSettingsApi(settings: SettingsData): Promise<SettingsData> {
  return apiFetch<SettingsData>("/api/settings", {
    method: "PUT",
    body: settings,
  });
}

export function patchSettingsApi(
  patch: PartialSettingsPayload,
): Promise<SettingsData> {
  return apiFetch<SettingsData>("/api/settings", {
    method: "PATCH",
    body: patch,
  });
}

// --- Telemetry & Insights endpoints (/api/telemetry/batch, /api/insights) ---

export function postTelemetryBatch(
  samples: TelemetrySamplePayload[],
): Promise<TelemetryBatchResult> {
  return apiFetch<TelemetryBatchResult>("/api/telemetry/batch", {
    method: "POST",
    body: samples,
  });
}

export function fetchInsightsApi(
  range: InsightRange,
  tzOffsetMinutes: number = new Date().getTimezoneOffset(),
): Promise<InsightsData> {
  const params = new URLSearchParams({
    range,
    tzOffsetMinutes: String(tzOffsetMinutes),
  });
  return apiFetch<InsightsData>(`/api/insights?${params.toString()}`, {
    method: "GET",
  });
}

export function exportInsightsApi(
  range: InsightRange,
  tzOffsetMinutes: number = new Date().getTimezoneOffset(),
): Promise<InsightsExportResponse> {
  const params = new URLSearchParams({
    range,
    tzOffsetMinutes: String(tzOffsetMinutes),
  });
  return apiFetch<InsightsExportResponse>(
    `/api/insights/export?${params.toString()}`,
    { method: "GET" },
  );
}

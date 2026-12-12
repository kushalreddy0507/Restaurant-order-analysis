export function getApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
  if (process.env.NODE_ENV === "development") {
    if (typeof window !== "undefined") {
      const host = window.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
      return `http://${host}:4100/api/v1`;
    }
    return "http://127.0.0.1:4100/api/v1";
  }
  return "/api/v1";
}

const requestTimeoutMs = 20_000;
let accessToken: string | null = null;
let refreshPromise: Promise<RefreshResult> | null = null;

type QueryParams = Record<string, string | number | boolean | null | undefined>;
type ApiResponse<T> = { data: T; status: number; headers: Headers };
type ApiError = Error & { response?: { status: number; data: unknown } };
export type SessionUserPayload = { id: string; name: string; email: string; role: "CUSTOMER" | "STAFF" | "ADMIN" | "MANAGER" };
type RefreshResult = { accessToken: string; user?: SessionUserPayload };

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function hasAccessToken() {
  return Boolean(accessToken);
}

function requestUrl(path: string, params?: QueryParams) {
  const origin = typeof window === "undefined" ? "http://127.0.0.1:3000" : window.location.origin;
  const base = new URL(`${getApiBaseUrl().replace(/\/+$/, "")}/`, origin);
  const url = new URL(path.replace(/^\/+/, ""), base);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url;
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const body = await response.text();
  if (!body) return null;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}

function responseError(status: number, data: unknown): ApiError {
  const body = data && typeof data === "object" ? data as { error?: { message?: string } | string; message?: string } : undefined;
  const nestedMessage = typeof body?.error === "object" ? body.error?.message : body?.error;
  const error = new Error(nestedMessage || body?.message || `Request failed (${status}).`) as ApiError;
  error.response = { status, data };
  return error;
}

async function fetchWithTimeout(url: URL, init: RequestInit) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The request timed out. Please try again.");
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function refreshSession(): Promise<RefreshResult> {
  refreshPromise ??= (async () => {
    const response = await fetchWithTimeout(requestUrl("/auth/refresh"), { method: "POST", credentials: "include" });
    const data = await readBody(response) as { accessToken?: string; user?: SessionUserPayload } | null;
    if (!response.ok || !data?.accessToken) throw responseError(response.status, data);
    accessToken = data.accessToken;
    return { accessToken: data.accessToken, user: data.user };
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function restoreSession(): Promise<SessionUserPayload | null> {
  const result = await refreshSession();
  return result.user ?? null;
}

async function request<T>(method: string, path: string, body?: unknown, params?: QueryParams, retried = false): Promise<ApiResponse<T>> {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetchWithTimeout(requestUrl(path, params), {
    method,
    headers,
    credentials: "include",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const authEndpoint = /\/auth\/(login|register|refresh|logout|forgot-password|reset-password)$/.test(path);
  if (response.status === 401 && !retried && !authEndpoint) {
    try {
      await refreshSession();
      return request<T>(method, path, body, params, true);
    } catch (error) {
      accessToken = null;
      throw error;
    }
  }

  const data = await readBody(response);
  if (!response.ok) throw responseError(response.status, data);
  return { data: data as T, status: response.status, headers: response.headers };
}

export const apiClient = {
  get<T>(path: string, config?: { params?: QueryParams }) {
    return request<T>("GET", path, undefined, config?.params);
  },
  post<T>(path: string, body?: unknown, config?: { params?: QueryParams }) {
    return request<T>("POST", path, body, config?.params);
  },
  patch<T>(path: string, body?: unknown, config?: { params?: QueryParams }) {
    return request<T>("PATCH", path, body, config?.params);
  },
  delete<T>(path: string, config?: { params?: QueryParams }) {
    return request<T>("DELETE", path, undefined, config?.params);
  },
};

export function apiErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "response" in error) {
    const body = (error as ApiError).response?.data as { error?: { message?: string } | string; message?: string } | undefined;
    const nestedMessage = typeof body?.error === "object" ? body.error?.message : body?.error;
    return nestedMessage || body?.message || fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

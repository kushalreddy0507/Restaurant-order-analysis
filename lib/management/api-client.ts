const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:4100/api/v1" : "/api/v1");
const requestTimeoutMs = 20_000;
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

type QueryParams = Record<string, string | number | boolean | null | undefined>;
type ApiResponse<T> = { data: T; status: number; headers: Headers };
type ApiError = Error & { response?: { status: number; data: unknown } };

export function setAccessToken(token: string | null) {
  accessToken = token;
}

function requestUrl(path: string, params?: QueryParams) {
  const origin = typeof window === "undefined" ? "http://127.0.0.1:3000" : window.location.origin;
  const base = new URL(`${apiBaseUrl.replace(/\/+$/, "")}/`, origin);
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

async function refreshAccessToken() {
  refreshPromise ??= (async () => {
    const response = await fetchWithTimeout(requestUrl("/auth/refresh"), { method: "POST", credentials: "include" });
    const data = await readBody(response) as { accessToken?: string } | null;
    if (!response.ok || !data?.accessToken) throw responseError(response.status, data);
    accessToken = data.accessToken;
    return data.accessToken;
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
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
      await refreshAccessToken();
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

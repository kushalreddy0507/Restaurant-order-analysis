import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:4100/api/v1";
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export const apiClient = axios.create({ baseURL: apiBaseUrl, withCredentials: true, timeout: 20_000, headers: { "Content-Type": "application/json" } });

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

apiClient.interceptors.response.use((response) => response, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
  const url = config?.url ?? "";
  const authEndpoint = /\/auth\/(login|register|refresh|logout|forgot-password|reset-password)$/.test(url);
  if (error.response?.status !== 401 || !config || config._retried || authEndpoint) throw error;
  config._retried = true;
  try {
    refreshPromise ??= axios.post<{ accessToken: string }>(`${apiBaseUrl}/auth/refresh`, undefined, { withCredentials: true, timeout: 20_000 }).then(({ data }) => {
      accessToken = data.accessToken;
      return data.accessToken;
    }).finally(() => { refreshPromise = null; });
    config.headers.Authorization = `Bearer ${await refreshPromise}`;
    return apiClient(config);
  } catch (refreshError) {
    accessToken = null;
    throw refreshError;
  }
});

export function apiErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { error?: { message?: string }; message?: string } | undefined;
    return body?.error?.message ?? body?.message ?? fallback;
  }
  return fallback;
}


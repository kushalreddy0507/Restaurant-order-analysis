import type { CookieOptions, Response } from "express";

export const REFRESH_COOKIE = "mise_refresh";
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function cookieOptions(): CookieOptions {
  const sameSite = process.env.COOKIE_SAME_SITE ?? "lax";
  const secure = process.env.NODE_ENV === "production" || sameSite === "none";
  return {
    httpOnly: true,
    secure,
    sameSite: sameSite as CookieOptions["sameSite"],
    domain: process.env.COOKIE_DOMAIN || undefined,
    path: "/api/v1/auth",
    maxAge: REFRESH_TTL_MS,
  };
}

export function setRefreshCookie(response: Response, token: string) {
  response.cookie(REFRESH_COOKIE, token, cookieOptions());
}

export function clearRefreshCookie(response: Response) {
  const options = cookieOptions();
  response.clearCookie(REFRESH_COOKIE, { ...options, maxAge: undefined });
}

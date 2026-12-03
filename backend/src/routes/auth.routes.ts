import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from "../lib/cookies";
import { loginUser, registerUser, requestPasswordReset, resetPassword, revokeRefreshToken, rotateRefreshToken } from "../services/auth.service";

export const authRoutes = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });
const emailSchema = z.object({ email: z.string().trim().email().max(254) });
const resetSchema = z.object({ token: z.string().min(20).max(300), password: z.string().min(8).max(128) });

authRoutes.post("/register", validateBody(registerSchema), asyncHandler(async (request, response) => {
  const result = await registerUser(request.body);
  setRefreshCookie(response, result.refreshToken);
  response.status(201).json({ user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn });
}));

authRoutes.post("/login", validateBody(loginSchema), asyncHandler(async (request, response) => {
  const result = await loginUser(request.body.email, request.body.password);
  setRefreshCookie(response, result.refreshToken);
  response.setHeader("Cache-Control", "no-store");
  response.json({ user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn });
}));

authRoutes.post("/refresh", asyncHandler(async (request, response) => {
  const token = request.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) throw new HttpError(401, "REFRESH_REQUIRED", "Sign in to continue.");
  const result = await rotateRefreshToken(token);
  setRefreshCookie(response, result.refreshToken);
  response.setHeader("Cache-Control", "no-store");
  response.json({ user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn });
}));

authRoutes.post("/logout", asyncHandler(async (request, response) => {
  await revokeRefreshToken(request.cookies?.[REFRESH_COOKIE] as string | undefined);
  clearRefreshCookie(response);
  response.json({ ok: true });
}));

authRoutes.get("/me", authenticate, (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json({ user: request.auth });
});

authRoutes.post("/forgot-password", validateBody(emailSchema), asyncHandler(async (request, response) => {
  await requestPasswordReset(request.body.email);
  response.status(202).json({ message: "If that account exists, a reset link has been sent." });
}));

authRoutes.post("/reset-password", validateBody(resetSchema), asyncHandler(async (request, response) => {
  await resetPassword(request.body.token, request.body.password);
  response.json({ message: "Password updated. Sign in with your new password." });
}));

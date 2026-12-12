import { createHash, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import type { Role, User } from "@prisma/client";
import { HttpError } from "../lib/errors";
import { loadJose } from "../lib/jose-loader";
import { prisma } from "../lib/prisma";
import { jwtSecret } from "../lib/jwt-secret";
import { invalidateCachedUser } from "../middleware/auth";

const DUMMY_HASH = "$2b$10$7M/knTfkWDz7r5LdszpD/u0.cf/yzoS/wtA3e5YW2ONozm4a3VD8W";

export const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");
export const hashPassword = (password: string) => bcrypt.hash(password, 10);

function safeUser(user: Pick<User, "id" | "name" | "email" | "role">) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

async function createAccessToken(user: Pick<User, "id" | "name" | "email" | "role">) {
  const { SignJWT } = await loadJose();
  return new SignJWT({ name: user.name, email: user.email, role: user.role, tokenType: "access" })
    .setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuedAt()
    .setExpirationTime(process.env.ACCESS_TOKEN_TTL || "15m").sign(jwtSecret("JWT_ACCESS_SECRET"));
}

async function createRefreshToken(user: Pick<User, "id" | "name" | "email" | "role">) {
  const { SignJWT } = await loadJose();
  const days = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS || 7));
  const token = await new SignJWT({ tokenType: "refresh" })
    .setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setJti(randomUUID()).setIssuedAt()
    .setExpirationTime(`${days}d`).sign(jwtSecret("JWT_REFRESH_SECRET"));
  await prisma.refreshToken.create({ data: { tokenHash: tokenDigest(token), userId: user.id, expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000) } });
  return token;
}

async function issue(user: Pick<User, "id" | "name" | "email" | "role">) {
  const [accessToken, refreshToken] = await Promise.all([createAccessToken(user), createRefreshToken(user)]);
  return { user: safeUser(user), accessToken, refreshToken, expiresIn: process.env.ACCESS_TOKEN_TTL || "15m" };
}

export async function registerUser(input: { name: string; email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new HttpError(409, "EMAIL_IN_USE", "An account with that email already exists.");
  const user = await prisma.user.create({ data: { name: input.name.trim(), email, passwordHash: await hashPassword(input.password), role: "CUSTOMER" } });
  return issue(user);
}

export async function loginUser(emailInput: string, password: string) {
  const email = emailInput.trim().toLowerCase();
  const [user] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, role: true, passwordHash: true } }),
    loadJose(),
  ]);
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH).catch(() => false);
  if (!user || !matches) throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");

  // Smoothly upgrade legacy cost-12 hashes to cost-10 so future logins verify ~4x faster.
  if (user.passwordHash.startsWith("$2b$12$") || user.passwordHash.startsWith("$2a$12$")) {
    const upgradedHash = await hashPassword(password);
    const [issued] = await Promise.all([
      issue(user),
      prisma.user.update({ where: { id: user.id }, data: { passwordHash: upgradedHash } }).catch(() => undefined),
    ]);
    return issued;
  }
  return issue(user);
}

export async function rotateRefreshToken(token: string) {
  let userId: string;
  try {
    const { jwtVerify } = await loadJose();
    const { payload } = await jwtVerify(token, jwtSecret("JWT_REFRESH_SECRET"), { algorithms: ["HS256"] });
    if (payload.tokenType !== "refresh" || !payload.sub) throw new Error("wrong token type");
    userId = payload.sub;
  } catch {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Sign in again.");
  }

  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: tokenDigest(token) }, include: { user: true } });
  if (!existing || existing.userId !== userId || existing.expiresAt <= new Date()) {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Sign in again.");
  }
  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw new HttpError(401, "REFRESH_TOKEN_REUSED", "This session was already used. Sign in again.");
  }

  const days = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS || 7));
  const { SignJWT } = await loadJose();
  const nextToken = await new SignJWT({ tokenType: "refresh" })
    .setProtectedHeader({ alg: "HS256" }).setSubject(userId).setJti(randomUUID()).setIssuedAt()
    .setExpirationTime(`${days}d`).sign(jwtSecret("JWT_REFRESH_SECRET"));
  const nextAccess = await createAccessToken(existing.user);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({ where: { id: existing.id, revokedAt: null, expiresAt: { gt: now } }, data: { revokedAt: now } });
    if (!claimed.count) throw new HttpError(401, "REFRESH_TOKEN_REUSED", "This session was already used. Sign in again.");
    await tx.refreshToken.create({ data: { tokenHash: tokenDigest(nextToken), userId, expiresAt: new Date(now.getTime() + days * 24 * 60 * 60 * 1000) } });
  });
  return { user: safeUser(existing.user), accessToken: nextAccess, refreshToken: nextToken, expiresIn: process.env.ACCESS_TOKEN_TTL || "15m" };
}

export async function revokeRefreshToken(token?: string) {
  if (!token) return;
  await prisma.refreshToken.updateMany({ where: { tokenHash: tokenDigest(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

async function sendPasswordResetEmail(email: string, rawToken: string) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) {
    if (process.env.NODE_ENV === "production") throw new Error("Password reset email is not configured.");
    console.warn("Password reset requested but SMTP_HOST/SMTP_FROM are not configured; configure SMTP to deliver reset email.");
    return;
  }
  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  const link = `${process.env.APP_ORIGIN || process.env.FRONTEND_URL || "http://127.0.0.1:3000"}/management/reset-password?token=${encodeURIComponent(rawToken)}`;
  await transporter.sendMail({ from, to: email, subject: "Reset your Mise password", text: `Use this one-time link within 15 minutes: ${link}` });
}

export async function requestPasswordReset(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) return;
  const raw = randomUUID() + randomUUID();
  const now = new Date();
  await prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } });
  await prisma.passwordResetToken.create({ data: { tokenHash: tokenDigest(raw), userId: user.id, expiresAt: new Date(now.getTime() + 15 * 60 * 1000) } });
  try {
    await sendPasswordResetEmail(user.email, raw);
  } catch (error) {
    // Keep the response indistinguishable when the email provider is unavailable.
    console.error("Password reset email delivery failed.", error);
  }
}

export async function resetPassword(rawToken: string, password: string) {
  const now = new Date();
  const reset = await prisma.passwordResetToken.findUnique({ where: { tokenHash: tokenDigest(rawToken) } });
  if (!reset || reset.usedAt || reset.expiresAt <= now) throw new HttpError(400, "RESET_TOKEN_INVALID", "This password reset link is invalid or expired.");
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const used = await tx.passwordResetToken.updateMany({ where: { id: reset.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (!used.count) throw new HttpError(400, "RESET_TOKEN_INVALID", "This password reset link is invalid or expired.");
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.refreshToken.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
  });
  invalidateCachedUser(reset.userId);
}

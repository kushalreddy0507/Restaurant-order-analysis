import { Role } from "@prisma/client";
import type { RequestHandler } from "express";
import { HttpError } from "../lib/errors";
import { loadJose } from "../lib/jose-loader";
import { prisma } from "../lib/prisma";
import { jwtSecret } from "../lib/jwt-secret";

type CachedAuth = NonNullable<Express.Request["auth"]>;
const USER_CACHE_TTL_MS = 5_000;
const userCache = new Map<string, { auth: CachedAuth; expiresAt: number }>();

export function invalidateCachedUser(userId: string) {
  userCache.delete(userId);
}

async function resolveAuthUser(userId: string): Promise<CachedAuth | null> {
  const now = Date.now();
  const cached = userCache.get(userId);
  if (cached && cached.expiresAt > now) return cached.auth;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user || !Object.values(Role).includes(user.role)) {
    userCache.delete(userId);
    return null;
  }

  const auth: CachedAuth = { userId: user.id, name: user.name, email: user.email, role: user.role };
  userCache.set(userId, { auth, expiresAt: now + USER_CACHE_TTL_MS });
  if (userCache.size > 500) {
    for (const [key, entry] of userCache) {
      if (entry.expiresAt <= now) userCache.delete(key);
    }
    while (userCache.size > 500) userCache.delete(userCache.keys().next().value!);
  }
  return auth;
}

async function authenticateRequest(request: Parameters<RequestHandler>[0]) {
  const header = request.header("authorization");
  if (!header?.startsWith("Bearer ")) throw new HttpError(401, "AUTH_REQUIRED", "Sign in to continue.");

  const token = header.slice(7);
  const { jwtVerify } = await loadJose();
  const key = jwtSecret("JWT_ACCESS_SECRET");
  let payload;
  try {
    ({ payload } = await jwtVerify(token, key, { algorithms: ["HS256"] }));
  } catch {
    throw new HttpError(401, "INVALID_TOKEN", "Your session has expired. Sign in again.");
  }

  if (payload.tokenType !== "access" || !payload.sub) throw new HttpError(401, "INVALID_TOKEN", "Your session has expired. Sign in again.");
  const auth = await resolveAuthUser(payload.sub);
  if (!auth) throw new HttpError(401, "INVALID_SESSION", "Your session is no longer valid.");
  request.auth = auth;
}

export const authenticate: RequestHandler = (request, _response, next) => {
  void authenticateRequest(request).then(() => next()).catch(next);
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) return next(new HttpError(401, "AUTH_REQUIRED", "Sign in to continue."));
    if (!roles.includes(request.auth.role)) return next(new HttpError(403, "FORBIDDEN", "You do not have permission to perform this action."));
    next();
  };
}

import { Role } from "@prisma/client";
import type { RequestHandler } from "express";
import { HttpError } from "../lib/errors";
import { loadJose } from "../lib/jose-loader";
import { prisma } from "../lib/prisma";

function accessSecret() {
  const value = process.env.JWT_ACCESS_SECRET;
  if (value && /^(replace|change|your-)/i.test(value)) throw new Error("JWT_ACCESS_SECRET must be a random secret.");
  if (!value || value.length < 32) throw new Error("JWT_ACCESS_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

export const authenticate: RequestHandler = async (request, _response, next) => {
  try {
    const header = request.header("authorization");
    if (!header?.startsWith("Bearer ")) throw new HttpError(401, "AUTH_REQUIRED", "Sign in to continue.");
    const token = header.slice(7);
    const { jwtVerify } = await loadJose();
    const { payload } = await jwtVerify(token, accessSecret(), { algorithms: ["HS256"] });
    if (payload.tokenType !== "access" || !payload.sub) throw new HttpError(401, "INVALID_TOKEN", "Your session has expired. Sign in again.");

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!user || !Object.values(Role).includes(user.role)) throw new HttpError(401, "INVALID_SESSION", "Your session is no longer valid.");
    request.auth = { userId: user.id, name: user.name, email: user.email, role: user.role };
    next();
  } catch (error) {
    if (error instanceof HttpError) return next(error);
    return next(new HttpError(401, "INVALID_TOKEN", "Your session has expired. Sign in again."));
  }
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) return next(new HttpError(401, "AUTH_REQUIRED", "Sign in to continue."));
    if (!roles.includes(request.auth.role)) return next(new HttpError(403, "FORBIDDEN", "You do not have permission to perform this action."));
    next();
  };
}

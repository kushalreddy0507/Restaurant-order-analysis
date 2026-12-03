import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession, type SessionUser } from "./auth";

/** Read the signed-in user from the httpOnly session cookie. */
export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
}

/** For API routes: returns the user or throws a 401 Response. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return user;
}

export async function requireRole(roles: SessionUser["role"][]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    throw new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }
  return user;
}

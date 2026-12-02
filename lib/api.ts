import { NextResponse } from "next/server";

/**
 * Wraps an API handler so thrown `Response`s (from requireUser/requireRole)
 * are returned as-is, and unexpected errors become a clean 500.
 */
export async function api(handler: () => Promise<Response>) {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("[api]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

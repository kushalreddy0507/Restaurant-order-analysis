import { NextResponse } from "next/server";
import {
  getAnalytics,
  getAnalyticsUncached,
  invalidateAnalytics,
} from "@/lib/analytics";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return api(async () => {
    await requireUser();
    const { searchParams } = new URL(request.url);
    const raw = Number(searchParams.get("days") ?? 30);
    const days = [7, 30, 90, 365].includes(raw) ? raw : 30;
    const refresh = searchParams.get("refresh") === "1";
    if (refresh) invalidateAnalytics();
    const data = refresh ? await getAnalyticsUncached(days) : await getAnalytics(days);
    return NextResponse.json(data);
  });
}

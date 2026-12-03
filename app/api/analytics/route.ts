import { NextResponse } from "next/server";
import { getAnalytics } from "@/lib/analytics";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return api(async () => {
    await requireUser();
    const { searchParams } = new URL(request.url);
    const raw = Number(searchParams.get("days") ?? 30);
    const days = [7, 30, 90, 365].includes(raw) ? raw : 30;
    const data = await getAnalytics(days);
    return NextResponse.json(data);
  });
}

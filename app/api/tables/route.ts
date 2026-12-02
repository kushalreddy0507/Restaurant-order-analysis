import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(async () => {
    const user = await getSession();
    if (!user) return NextResponse.json({ tables: [] });

    const tables = await prisma.restaurantTable.findMany({
      orderBy: { label: "asc" },
      select: { id: true, label: true, capacity: true },
    });
    return NextResponse.json({ tables });
  });
}

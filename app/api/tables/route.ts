import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(async () => {
    await requireUser();
    const tables = await prisma.restaurantTable.findMany({
      orderBy: { label: "asc" },
      select: { id: true, label: true, capacity: true },
    });
    return NextResponse.json({ tables });
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, requireUser } from "@/lib/session";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return api(async () => {
    await requireUser();
    const categories = await prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { items: true } } },
    });
    return NextResponse.json({ categories });
  });
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  return api(async () => {
    await requireRole(["ADMIN", "MANAGER"]);
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }
    const exists = await prisma.category.findUnique({
      where: { name: parsed.data.name },
    });
    if (exists) {
      return NextResponse.json({ error: "Category already exists." }, { status: 409 });
    }
    const category = await prisma.category.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
      },
    });
    return NextResponse.json({ category }, { status: 201 });
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, requireUser } from "@/lib/session";
import { api } from "@/lib/api";
import { invalidateAnalytics } from "@/lib/analytics";
import { getMenuItems, invalidateMenuData } from "@/lib/menu-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return api(async () => {
    await requireUser();
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const categoryId = searchParams.get("categoryId") ?? undefined;

    const items = await getMenuItems(categoryId ?? "", search);

    return NextResponse.json({ items });
  });
}

const createSchema = z.object({
  restaurantId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  categoryId: z.string().uuid(),
  price: z.coerce.number().min(0).max(10000),
  cost: z.coerce.number().min(0).max(10000),
  isActive: z.coerce.boolean().optional(),
});

export async function POST(request: Request) {
  return api(async () => {
    await requireRole(["ADMIN", "MANAGER"]);
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Check the item name, category, price and cost." },
        { status: 400 }
      );
    }
    if (parsed.data.cost > parsed.data.price) {
      return NextResponse.json(
        { error: "Cost should not be higher than the selling price." },
        { status: 400 }
      );
    }
    const restaurant = parsed.data.restaurantId
      ? await prisma.restaurant.findFirst({ where: { OR: [{ slug: parsed.data.restaurantId }, ...( /^[0-9a-f-]{36}$/i.test(parsed.data.restaurantId) ? [{ id: parsed.data.restaurantId }] : [])] } })
      : await prisma.restaurant.findFirst({ orderBy: [{ createdAt: "asc" }, { name: "asc" }] });
    if (!restaurant) return NextResponse.json({ error: "Select a valid restaurant outlet." }, { status: 400 });
    const item = await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        categoryId: parsed.data.categoryId,
        price: parsed.data.price,
        cost: parsed.data.cost,
        isActive: parsed.data.isActive ?? true,
      },
      include: { category: { select: { id: true, name: true } } },
    });
    invalidateAnalytics();
    invalidateMenuData();
    return NextResponse.json({ item }, { status: 201 });
  });
}

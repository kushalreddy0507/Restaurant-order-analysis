import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { api } from "@/lib/api";
import { invalidateAnalytics } from "@/lib/analytics";
import { invalidateMenuData } from "@/lib/menu-data";

export const dynamic = "force-dynamic";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  categoryId: z.string().uuid().optional(),
  price: z.coerce.number().min(0).max(10000).optional(),
  cost: z.coerce.number().min(0).max(10000).optional(),
  isActive: z.coerce.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return api(async () => {
    await requireRole(["ADMIN", "MANAGER"]);
    const { id } = await params;
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid menu item data." }, { status: 400 });
    }

    const existing = await prisma.menuItem.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    }

    const price = parsed.data.price ?? Number(existing.price);
    const cost = parsed.data.cost ?? Number(existing.cost);
    if (cost > price) {
      return NextResponse.json(
        { error: "Cost should not be higher than the selling price." },
        { status: 400 }
      );
    }

    const item = await prisma.menuItem.update({
      where: { id },
      data: parsed.data,
      include: { category: { select: { id: true, name: true } } },
    });
    invalidateAnalytics();
    invalidateMenuData();
    return NextResponse.json({ item });
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  return api(async () => {
    await requireRole(["ADMIN", "MANAGER"]);
    const { id } = await params;

    const used = await prisma.orderItem.count({ where: { menuItemId: id } });
    if (used > 0) {
      // Keep sales history intact — retire the item instead of deleting it.
      const item = await prisma.menuItem.update({
        where: { id },
        data: { isActive: false },
      });
      invalidateAnalytics();
      invalidateMenuData();
      return NextResponse.json({
        item,
        retired: true,
        message: "Item has sales history, so it was deactivated instead of deleted.",
      });
    }

    await prisma.menuItem.delete({ where: { id } });
    invalidateAnalytics();
    invalidateMenuData();
    return NextResponse.json({ ok: true, retired: false });
  });
}

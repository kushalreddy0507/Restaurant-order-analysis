import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";
import { invalidateAnalytics } from "@/lib/analytics";
import { getOrders, invalidateOrders } from "@/lib/order-data";

export const dynamic = "force-dynamic";

const STATUSES = [
  "PENDING",
  "PREPARING",
  "SERVED",
  "COMPLETED",
  "CANCELLED",
] as const;
const TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;

export async function GET(request: Request) {
  return api(async () => {
    await requireUser();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const type = searchParams.get("type");
    const search = (searchParams.get("search") ?? "").trim();

    const orders = await getOrders(status ?? "", type ?? "", search);

    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        type: o.type,
        status: o.status,
        customerName: o.customerName,
        tableLabel: o.table?.label ?? null,
        createdAt: o.createdAt.toISOString(),
        total: o.items.reduce(
          (s, i) => s + i.quantity * Number(i.unitPrice),
          0
        ),
        itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
        items: o.items.map((i) => ({
          id: i.id,
          name: i.menuItem.name,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
        })),
      })),
    });
  });
}

const createSchema = z.object({
  restaurantId: z.string().min(1).optional(),
  paymentMethod: z.enum(["CASH", "CARD", "UPI"]).default("CASH"),
  type: z.enum(TYPES),
  tableId: z.string().uuid().nullish(),
  customerName: z.string().trim().max(80).optional().or(z.literal("")),
  status: z.enum(STATUSES).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(50),
      })
    )
    .min(1, "Add at least one item"),
});

export async function POST(request: Request) {
  return api(async () => {
    const user = await requireUser();
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Add at least one item with a valid quantity." },
        { status: 400 }
      );
    }
    const { items, type, tableId, customerName, status, paymentMethod } = parsed.data;
    const restaurant = parsed.data.restaurantId
      ? await prisma.restaurant.findFirst({ where: { OR: [{ slug: parsed.data.restaurantId }, ...( /^[0-9a-f-]{36}$/i.test(parsed.data.restaurantId) ? [{ id: parsed.data.restaurantId }] : [])] } })
      : await prisma.restaurant.findFirst({ orderBy: [{ createdAt: "asc" }, { name: "asc" }] });
    if (!restaurant) return NextResponse.json({ error: "Select a valid restaurant outlet." }, { status: 400 });

    const menuItems = await prisma.menuItem.findMany({
      where: { id: { in: items.map((i) => i.menuItemId) }, restaurantId: restaurant.id, isActive: true },
    });
    if (menuItems.length !== new Set(items.map((i) => i.menuItemId)).size) {
      return NextResponse.json(
        { error: "One or more items are unavailable." },
        { status: 400 }
      );
    }

    const byId = new Map(menuItems.map((m) => [m.id, m]));
    const orderStatus = status ?? "COMPLETED";
    const orderLines = items.map((line) => {
      const item = byId.get(line.menuItemId)!;
      return { menuItemId: item.id, quantity: line.quantity, unitPrice: item.price, unitCost: item.cost };
    });
    const totalCents = orderLines.reduce((sum, line) => sum + Math.round(Number(line.unitPrice) * 100) * line.quantity, 0);
    const totalAmount = totalCents / 100;

    const order = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
          where: { userId: user.id },
          create: { userId: user.id, name: customerName || user.name, email: user.email },
          update: { name: customerName || user.name, email: user.email },
        });
      return tx.order.create({
        data: {
          restaurantId: restaurant.id,
          customerId: customer.id,
          userId: user.id,
          totalAmount,
          type,
          status: orderStatus,
          tableId: type === "DINE_IN" ? tableId ?? null : null,
          customerName: customerName || user.name,
          completedAt: orderStatus === "COMPLETED" ? new Date() : null,
          items: { create: orderLines },
          payments: { create: { amount: totalAmount, method: paymentMethod, status: orderStatus === "COMPLETED" ? "PAID" : orderStatus === "CANCELLED" ? "FAILED" : "PENDING" } },
        },
        include: {
          table: { select: { label: true } },
          items: { include: { menuItem: { select: { name: true } } } },
        },
      });
    });

    invalidateAnalytics();
    invalidateOrders();

    return NextResponse.json(
      {
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          total: Number(order.totalAmount),
        },
      },
      { status: 201 }
    );
  });
}

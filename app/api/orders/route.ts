import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";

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

    const where: Prisma.OrderWhereInput = {};
    if (status && STATUSES.includes(status as (typeof STATUSES)[number])) {
      where.status = status as (typeof STATUSES)[number];
    }
    if (type && TYPES.includes(type as (typeof TYPES)[number])) {
      where.type = type as (typeof TYPES)[number];
    }
    if (search) {
      const asNumber = Number(search.replace(/^#/, ""));
      where.OR = [
        ...(Number.isFinite(asNumber) && asNumber > 0
          ? [{ orderNumber: asNumber }]
          : []),
        { customerName: { contains: search, mode: "insensitive" as const } },
      ];
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        table: { select: { label: true } },
        items: {
          include: { menuItem: { select: { name: true } } },
        },
      },
    });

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
    await requireUser();
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Add at least one item with a valid quantity." },
        { status: 400 }
      );
    }
    const { items, type, tableId, customerName, status } = parsed.data;

    const menuItems = await prisma.menuItem.findMany({
      where: { id: { in: items.map((i) => i.menuItemId) }, isActive: true },
    });
    if (menuItems.length !== new Set(items.map((i) => i.menuItemId)).size) {
      return NextResponse.json(
        { error: "One or more items are unavailable." },
        { status: 400 }
      );
    }

    const byId = new Map(menuItems.map((m) => [m.id, m]));
    const orderStatus = status ?? "COMPLETED";

    const order = await prisma.order.create({
      data: {
        type,
        status: orderStatus,
        tableId: type === "DINE_IN" ? tableId ?? null : null,
        customerName: customerName || null,
        completedAt: orderStatus === "COMPLETED" ? new Date() : null,
        items: {
          create: items.map((line) => {
            const item = byId.get(line.menuItemId)!;
            return {
              menuItemId: item.id,
              quantity: line.quantity,
              unitPrice: item.price,
              unitCost: item.cost,
            };
          }),
        },
      },
      include: {
        table: { select: { label: true } },
        items: { include: { menuItem: { select: { name: true } } } },
      },
    });

    return NextResponse.json(
      {
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          total: order.items.reduce(
            (s, i) => s + i.quantity * Number(i.unitPrice),
            0
          ),
        },
      },
      { status: 201 }
    );
  });
}

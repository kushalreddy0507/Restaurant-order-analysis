import { revalidateTag, unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

const STATUSES = ["PENDING", "PREPARING", "SERVED", "COMPLETED", "CANCELLED"] as const;
const TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;

const queryOrders = unstable_cache(
  async (status: string, type: string, search: string) => {
    const where: Prisma.OrderWhereInput = {};
    if (status && STATUSES.includes(status as (typeof STATUSES)[number])) where.status = status as (typeof STATUSES)[number];
    if (type && TYPES.includes(type as (typeof TYPES)[number])) where.type = type as (typeof TYPES)[number];
    if (search) {
      const asNumber = Number(search.replace(/^#/, ""));
      where.OR = [
        ...(Number.isFinite(asNumber) && asNumber > 0 ? [{ orderNumber: asNumber }] : []),
        { customerName: { contains: search, mode: "insensitive" } },
      ];
    }
    return prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        table: { select: { label: true } },
        items: { include: { menuItem: { select: { name: true } } } },
      },
    });
  },
  ["orders"],
  { revalidate: 30, tags: ["orders"] },
);

export function getOrders(status = "", type = "", search = "") {
  return queryOrders(status, type, search);
}

export function invalidateOrders() {
  revalidateTag("orders");
}

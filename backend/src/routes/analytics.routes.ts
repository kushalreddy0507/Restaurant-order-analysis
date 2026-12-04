import { Router } from "express";
import type { Request } from "express";
import { Prisma, Role } from "@prisma/client";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "./restaurant.routes";

export const analyticsRoutes = Router();
analyticsRoutes.use(authenticate, requireRole(Role.ADMIN));

function restaurantOffsetMinutes() {
  const match = /^([+-])([0-9]{2}):([0-9]{2})$/.exec(process.env.RESTAURANT_UTC_OFFSET ?? "+05:30");
  if (!match) return 330;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function dateBoundary(value: string, exclusiveEnd = false) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  if (!match) throw new HttpError(400, "DATE_RANGE_INVALID", "Dates must use YYYY-MM-DD format.");
  const [year, month, day] = match.slice(1).map(Number);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  if (localDate.getUTCFullYear() !== year || localDate.getUTCMonth() !== month - 1 || localDate.getUTCDate() !== day) throw new HttpError(400, "DATE_RANGE_INVALID", "Provide valid calendar dates.");
  if (exclusiveEnd) localDate.setUTCDate(localDate.getUTCDate() + 1);
  return new Date(localDate.getTime() - restaurantOffsetMinutes() * 60_000);
}

async function filters(request: Request) {
  const restaurantKey = String(request.query.restaurantId ?? "");
  const restaurant = restaurantKey ? await resolveRestaurant(restaurantKey) : null;
  if (restaurantKey && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const fromInput = request.query.from ? String(request.query.from) : undefined;
  const toInput = request.query.to ? String(request.query.to) : undefined;
  const fromValue = fromInput ? dateBoundary(fromInput) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toExclusive = toInput ? dateBoundary(toInput, true) : new Date();
  if (fromValue >= toExclusive) throw new HttpError(400, "DATE_RANGE_INVALID", "The start date must be on or before the end date.");
  const mode = String(request.query.mode ?? "ALL");
  if (!["ALL", "DINE_IN", "ONLINE"].includes(mode)) throw new HttpError(400, "ORDER_MODE_INVALID", "Mode must be ALL, DINE_IN, or ONLINE.");
  const where: Prisma.OrderWhereInput = { status: { not: "CANCELLED" }, createdAt: { gte: fromValue, lt: toExclusive }, ...(restaurant ? { restaurantId: restaurant.id } : {}), ...(mode === "DINE_IN" ? { mode: "DINE_IN" } : mode === "ONLINE" ? { mode: "ONLINE" } : {}) };
  const sqlConditions = [
    Prisma.sql`o."status" <> 'CANCELLED'::"OrderStatus"`,
    Prisma.sql`o."createdAt" >= ${fromValue}`,
    Prisma.sql`o."createdAt" < ${toExclusive}`,
  ];
  if (restaurant) sqlConditions.push(Prisma.sql`o."restaurantId" = ${restaurant.id}::uuid`);
  if (mode === "DINE_IN" || mode === "ONLINE") sqlConditions.push(Prisma.sql`o."mode" = ${mode}::"OrderMode"`);
  return { restaurant, where, sqlWhere: Prisma.join(sqlConditions, " AND ") };
}

analyticsRoutes.get("/summary", asyncHandler(async (request, response) => {
  const { where, sqlWhere } = await filters(request);
  const offsetMinutes = restaurantOffsetMinutes();
  const [totalsRows, peakRows, refundCount] = await Promise.all([
    prisma.$queryRaw<Array<{ totalRevenue: Prisma.Decimal; refundAmount: Prisma.Decimal; totalSold: bigint; refundUnits: bigint; orderCount: bigint }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "totalRevenue",
        COALESCE(SUM(oi."refundedQuantity" * oi."unitPrice"), 0) AS "refundAmount",
        COALESCE(SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity")), 0)::bigint AS "totalSold",
        COALESCE(SUM(oi."refundedQuantity"), 0)::bigint AS "refundUnits",
        COUNT(DISTINCT o."id")::bigint AS "orderCount"
      FROM "Order" AS o
      LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
      WHERE ${sqlWhere}
    `),
    prisma.$queryRaw<Array<{ hour: number }>>(Prisma.sql`
      SELECT EXTRACT(HOUR FROM ((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute')))::int AS "hour"
      FROM "Order" AS o
      WHERE ${sqlWhere}
      GROUP BY "hour"
      ORDER BY COUNT(*) DESC, "hour" ASC
      LIMIT 1
    `),
    prisma.refund.count({ where: { status: "APPROVED", order: { ...where } } }),
  ]);
  const totals = totalsRows[0];
  const totalRevenue = Number(totals?.totalRevenue ?? 0);
  const refunds = Number(totals?.refundAmount ?? 0);
  const orderCount = Number(totals?.orderCount ?? 0n);
  response.json({ totalRevenue: round(totalRevenue), refundAmount: round(refunds), refundCount, refundUnits: Number(totals?.refundUnits ?? 0n), totalSold: Number(totals?.totalSold ?? 0n), peakHour: peakRows[0]?.hour ?? null, netRevenue: round(totalRevenue - refunds), orderCount, averageOrderValue: orderCount ? round((totalRevenue - refunds) / orderCount) : 0 });
}));

analyticsRoutes.get("/revenue-by-item", asyncHandler(async (request, response) => {
  const { sqlWhere } = await filters(request);
  response.json({ items: (await aggregateItems(sqlWhere)).sort((a, b) => b.revenue - a.revenue) });
}));

analyticsRoutes.get("/top-items", asyncHandler(async (request, response) => {
  const { sqlWhere } = await filters(request);
  const items = (await aggregateItems(sqlWhere)).map((item) => ({ ...item, quantity: Math.max(0, item.quantity - item.refundedQuantity) }));
  response.json({ items: items.sort((a, b) => b.quantity - a.quantity).slice(0, 10) });
}));

analyticsRoutes.get("/refunds-by-item", asyncHandler(async (request, response) => {
  const { sqlWhere } = await filters(request);
  const rows = await prisma.$queryRaw<Array<{ itemId: string; name: string; refundAmount: Prisma.Decimal; refundedQuantity: bigint; refundCount: bigint }>>(Prisma.sql`
    SELECT mi."id" AS "itemId", mi."name",
      COALESCE(SUM(ri."amount"), 0) AS "refundAmount",
      COALESCE(SUM(ri."quantity"), 0)::bigint AS "refundedQuantity",
      COUNT(ri."id")::bigint AS "refundCount"
    FROM "RefundItem" AS ri
    INNER JOIN "Refund" AS r ON r."id" = ri."refundId"
    INNER JOIN "Order" AS o ON o."id" = r."orderId"
    INNER JOIN "OrderItem" AS oi ON oi."id" = ri."orderItemId"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    WHERE r."status" = 'APPROVED'::"RefundStatus" AND ${sqlWhere}
    GROUP BY mi."id", mi."name"
    ORDER BY SUM(ri."amount") DESC
  `);
  response.json({ items: rows.map((row) => ({ itemId: row.itemId, name: row.name, refundAmount: round(Number(row.refundAmount)), refundedQuantity: Number(row.refundedQuantity), refundCount: Number(row.refundCount) })) });
}));

analyticsRoutes.get("/revenue-timeline", asyncHandler(async (request, response) => {
  const { sqlWhere } = await filters(request);
  const offsetMinutes = restaurantOffsetMinutes();
  const rows = await prisma.$queryRaw<Array<{ date: string; revenue: Prisma.Decimal; refunds: Prisma.Decimal; orders: bigint }>>(Prisma.sql`
    SELECT TO_CHAR((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute'), 'YYYY-MM-DD') AS "date",
      COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "revenue",
      COALESCE(SUM(oi."refundedQuantity" * oi."unitPrice"), 0) AS "refunds",
      COUNT(DISTINCT o."id")::bigint AS "orders"
    FROM "Order" AS o
    LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
    WHERE ${sqlWhere}
    GROUP BY "date"
    ORDER BY "date" ASC
  `);
  response.json({ timeline: rows.map((point) => { const revenue = Number(point.revenue); const refunds = Number(point.refunds); return { date: point.date, revenue: round(revenue), refunds: round(refunds), orders: Number(point.orders), netRevenue: round(revenue - refunds) }; }) });
}));

analyticsRoutes.get("/stock", asyncHandler(async (request, response) => {
  const { restaurant, where } = await filters(request);
  const items = await prisma.menuItem.findMany({ where: restaurant ? { restaurantId: restaurant.id } : {}, select: { id: true, name: true, openingStock: true, stockQuantity: true, lowStockAt: true, cost: true, category: { select: { name: true } } }, orderBy: { name: "asc" } });
  const itemIds = items.map((item) => item.id);
  const [sales, purchases] = await Promise.all([
    itemIds.length ? prisma.orderItem.groupBy({ by: ["menuItemId", "unitCost"], where: { menuItemId: { in: itemIds }, order: where }, _sum: { quantity: true, refundedQuantity: true } }) : Promise.resolve([]),
    itemIds.length ? prisma.stockLog.groupBy({ by: ["menuItemId"], where: { menuItemId: { in: itemIds }, kind: "PURCHASE", delta: { gt: 0 } }, _sum: { delta: true } }) : Promise.resolve([]),
  ]);
  const usage = new Map<string, { grossSold: number; refunded: number; amountSpent: number }>();
  for (const line of sales) {
    const quantity = line._sum.quantity ?? 0;
    const refundedQuantity = line._sum.refundedQuantity ?? 0;
    const row = usage.get(line.menuItemId) ?? { grossSold: 0, refunded: 0, amountSpent: 0 };
    row.grossSold += quantity;
    row.refunded += refundedQuantity;
    row.amountSpent += Math.max(0, quantity - refundedQuantity) * Number(line.unitCost);
    usage.set(line.menuItemId, row);
  }
  const purchaseByItem = new Map(purchases.map((row) => [row.menuItemId, row._sum.delta ?? 0]));
  const out = items.map((item) => {
    const soldRows = usage.get(item.id) ?? { grossSold: 0, refunded: 0, amountSpent: 0 };
    const grossSold = soldRows.grossSold;
    const refunded = soldRows.refunded;
    const purchased = item.openingStock + (purchaseByItem.get(item.id) ?? 0);
    return { itemId: item.id, name: item.name, category: item.category.name, openingStock: item.openingStock, sold: Math.max(0, grossSold - refunded), remaining: item.stockQuantity, amountSpent: round(soldRows.amountSpent), stockPurchaseValue: round(purchased * Number(item.cost)), lowStock: item.stockQuantity <= item.lowStockAt };
  });
  response.json({ items: out });
}));

async function aggregateItems(sqlWhere: Prisma.Sql) {
  const rows = await prisma.$queryRaw<Array<{ itemId: string; name: string; category: string; quantity: bigint; refundedQuantity: bigint; revenue: Prisma.Decimal; netRevenue: Prisma.Decimal; cost: Prisma.Decimal }>>(Prisma.sql`
    SELECT mi."id" AS "itemId", mi."name", c."name" AS "category",
      COALESCE(SUM(oi."quantity"), 0)::bigint AS "quantity",
      COALESCE(SUM(oi."refundedQuantity"), 0)::bigint AS "refundedQuantity",
      COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "revenue",
      COALESCE(SUM((oi."quantity" - oi."refundedQuantity") * oi."unitPrice"), 0) AS "netRevenue",
      COALESCE(SUM((oi."quantity" - oi."refundedQuantity") * oi."unitCost"), 0) AS "cost"
    FROM "Order" AS o
    INNER JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
    WHERE ${sqlWhere}
    GROUP BY mi."id", mi."name", c."name"
  `);
  return rows.map((row) => {
    const revenue = Number(row.revenue);
    const netRevenue = Number(row.netRevenue);
    return { itemId: row.itemId, name: row.name, category: row.category, quantity: Number(row.quantity), refundedQuantity: Number(row.refundedQuantity), revenue: round(revenue), netRevenue: round(netRevenue), cost: round(Number(row.cost)), refundAmount: round(revenue - netRevenue) };
  });
}

function round(value: number) { return Math.round(value * 100) / 100; }

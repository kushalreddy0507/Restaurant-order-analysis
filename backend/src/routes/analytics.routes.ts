import { Router } from "express";
import type { Request } from "express";
import { Prisma, Role } from "@prisma/client";
import { authenticate, requireRole } from "../middleware/auth";
import { registerAnalyticsCache } from "../lib/analytics-cache";
import { asyncHandler, HttpError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "./restaurant.routes";

export const analyticsRoutes = Router();
analyticsRoutes.use(authenticate, requireRole(Role.ADMIN, Role.MANAGER));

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
  const baseConditions = [
    Prisma.sql`o."status" <> 'CANCELLED'::"OrderStatus"`,
    Prisma.sql`o."createdAt" >= ${fromValue}`,
    Prisma.sql`o."createdAt" < ${toExclusive}`,
  ];
  if (restaurant) baseConditions.push(Prisma.sql`o."restaurantId" = ${restaurant.id}::uuid`);
  if (mode === "DINE_IN" || mode === "ONLINE") baseConditions.push(Prisma.sql`o."mode" = ${mode}::"OrderMode"`);
  const baseWhere = Prisma.join(baseConditions, " AND ");
  const paidOrdersCte = Prisma.sql`
    WITH paid_orders AS (
      SELECT o."id", o."restaurantId", o."createdAt", o."totalAmount"
      FROM "Order" AS o
      LEFT JOIN "Payment" AS p ON p."orderId" = o."id" AND p."status" = 'PAID'::"PaymentStatus"
      WHERE ${baseWhere}
      GROUP BY o."id", o."restaurantId", o."createdAt", o."totalAmount"
      HAVING COALESCE(SUM(p."amount"), 0) >= o."totalAmount"
    )
  `;
  return { restaurant, fromValue, toExclusive, mode, where, paidOrdersCte };
}

type DashboardPayload = {
  summary: { totalRevenue: number; refundAmount: number; refundCount: number; refundUnits: number; netRevenue: number; orderCount: number; averageOrderValue: number; totalSold: number; peakHour: number | null };
  revenueItems: Awaited<ReturnType<typeof aggregateItems>>;
  topItems: Array<{ itemId: string; name: string; category: string; quantity: number }>;
  timeline: Array<{ date: string; netRevenue: number }>;
  stock: Array<{ itemId: string; name: string; category: string; openingStock: number; sold: number; remaining: number; amountSpent: number; lowStock: boolean }>;
};

const dashboardCache = new Map<string, { expiresAt: number; data?: DashboardPayload; pending?: Promise<DashboardPayload> }>();
registerAnalyticsCache(dashboardCache);
const DASHBOARD_CACHE_TTL_MS = 15_000;

async function createDashboardPayload(restaurant: Awaited<ReturnType<typeof resolveRestaurant>> | null, paidOrdersCte: Prisma.Sql): Promise<DashboardPayload> {
  const offsetMinutes = restaurantOffsetMinutes();
  const [totalsRows, peakRows, refundRows, revenueItems, timelineRows, stockRows] = await Promise.all([
    prisma.$queryRaw<Array<{ totalRevenue: Prisma.Decimal; refundAmount: Prisma.Decimal; totalSold: bigint; refundUnits: bigint; orderCount: bigint }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "totalRevenue",
        COALESCE(SUM(oi."refundedQuantity" * oi."unitPrice"), 0) AS "refundAmount",
        COALESCE(SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity")), 0)::bigint AS "totalSold",
        COALESCE(SUM(oi."refundedQuantity"), 0)::bigint AS "refundUnits",
        COUNT(DISTINCT o."id")::bigint AS "orderCount"
      FROM paid_orders AS o LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
    `),
    prisma.$queryRaw<Array<{ hour: number }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT EXTRACT(HOUR FROM ((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute')))::int AS "hour"
      FROM paid_orders AS o GROUP BY "hour" ORDER BY COUNT(*) DESC, "hour" ASC LIMIT 1
    `),
    prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT COUNT(*)::bigint AS "count" FROM "Refund" AS r
      INNER JOIN paid_orders AS o ON o."id" = r."orderId"
      WHERE r."status" = 'APPROVED'::"RefundStatus"
    `),
    aggregateItems(paidOrdersCte),
    prisma.$queryRaw<Array<{ date: string; netRevenue: Prisma.Decimal }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT TO_CHAR((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute'), 'YYYY-MM-DD') AS "date",
        COALESCE(SUM((oi."quantity" - oi."refundedQuantity") * oi."unitPrice"), 0) AS "netRevenue"
      FROM paid_orders AS o LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
      GROUP BY "date" ORDER BY "date" ASC
    `),
    prisma.$queryRaw<Array<{ itemId: string; name: string; category: string; openingStock: number; sold: bigint; remaining: number; amountSpent: Prisma.Decimal; lowStock: boolean }>>(Prisma.sql`
      ${paidOrdersCte},
      usage AS (
        SELECT oi."menuItemId", SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity"))::bigint AS sold,
          SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity") * oi."unitCost") AS "amountSpent"
        FROM paid_orders AS o INNER JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
        GROUP BY oi."menuItemId"
      )
      SELECT mi."id" AS "itemId", mi."name", c."name" AS "category", mi."openingStock",
        COALESCE(usage.sold, 0)::bigint AS sold, mi."stockQuantity" AS remaining,
        COALESCE(usage."amountSpent", 0) AS "amountSpent", (mi."stockQuantity" <= mi."lowStockAt") AS "lowStock"
      FROM "MenuItem" AS mi INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
      LEFT JOIN usage ON usage."menuItemId" = mi."id"
      WHERE ${restaurant ? Prisma.sql`mi."restaurantId" = ${restaurant.id}::uuid` : Prisma.sql`TRUE`}
      ORDER BY mi."stockQuantity" ASC, mi."name" ASC
    `),
  ]);

  const totals = totalsRows[0];
  const totalRevenue = Number(totals?.totalRevenue ?? 0);
  const refundAmount = Number(totals?.refundAmount ?? 0);
  const orderCount = Number(totals?.orderCount ?? 0n);
  const topItems = [...revenueItems]
    .map((item) => ({ itemId: item.itemId, name: item.name, category: item.category, quantity: Math.max(0, item.quantity - item.refundedQuantity) }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
    .slice(0, 10);
  return {
    summary: {
      totalRevenue: round(totalRevenue), refundAmount: round(refundAmount), refundCount: Number(refundRows[0]?.count ?? 0n),
      refundUnits: Number(totals?.refundUnits ?? 0n), netRevenue: round(totalRevenue - refundAmount), orderCount,
      averageOrderValue: orderCount ? round((totalRevenue - refundAmount) / orderCount) : 0,
      totalSold: Number(totals?.totalSold ?? 0n), peakHour: peakRows[0]?.hour ?? null,
    },
    revenueItems,
    topItems,
    timeline: timelineRows.map((row) => ({ date: row.date, netRevenue: round(Number(row.netRevenue)) })),
    stock: stockRows.map((row) => ({ ...row, sold: Number(row.sold), amountSpent: round(Number(row.amountSpent)) })),
  };
}

function cachedDashboard(key: string, load: () => Promise<DashboardPayload>, force: boolean) {
  const now = Date.now();
  const cached = dashboardCache.get(key);
  if (!force && cached?.data && cached.expiresAt > now) return Promise.resolve(cached.data);
  if (!force && cached?.pending) return cached.pending;
  const pending = load().then((data) => {
    dashboardCache.set(key, { data, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS });
    if (dashboardCache.size > 64) {
      for (const [cacheKey, entry] of dashboardCache) if (entry.expiresAt <= Date.now()) dashboardCache.delete(cacheKey);
      while (dashboardCache.size > 64) dashboardCache.delete(dashboardCache.keys().next().value!);
    }
    return data;
  }).catch((error) => { dashboardCache.delete(key); throw error; });
  dashboardCache.set(key, { expiresAt: 0, data: cached?.data, pending });
  return pending;
}

analyticsRoutes.get("/dashboard", asyncHandler(async (request, response) => {
  const { restaurant, fromValue, toExclusive, mode, paidOrdersCte } = await filters(request);
  const key = [restaurant?.id ?? "all", fromValue.toISOString(), toExclusive.toISOString(), mode].join("|");
  const data = await cachedDashboard(key, () => createDashboardPayload(restaurant, paidOrdersCte), request.query.refresh === "1");
  response.json(data);
}));

analyticsRoutes.get("/summary", asyncHandler(async (request, response) => {
  const { paidOrdersCte } = await filters(request);
  const offsetMinutes = restaurantOffsetMinutes();
  const [totalsRows, peakRows, refundRows] = await Promise.all([
    prisma.$queryRaw<Array<{ totalRevenue: Prisma.Decimal; refundAmount: Prisma.Decimal; totalSold: bigint; refundUnits: bigint; orderCount: bigint }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT
        COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "totalRevenue",
        COALESCE(SUM(oi."refundedQuantity" * oi."unitPrice"), 0) AS "refundAmount",
        COALESCE(SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity")), 0)::bigint AS "totalSold",
        COALESCE(SUM(oi."refundedQuantity"), 0)::bigint AS "refundUnits",
        COUNT(DISTINCT o."id")::bigint AS "orderCount"
      FROM paid_orders AS o
      LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
    `),
    prisma.$queryRaw<Array<{ hour: number }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT EXTRACT(HOUR FROM ((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute')))::int AS "hour"
      FROM paid_orders AS o
      GROUP BY "hour"
      ORDER BY COUNT(*) DESC, "hour" ASC
      LIMIT 1
    `),
    prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      ${paidOrdersCte}
      SELECT COUNT(*)::bigint AS "count"
      FROM "Refund" AS r
      INNER JOIN paid_orders AS o ON o."id" = r."orderId"
      WHERE r."status" = 'APPROVED'::"RefundStatus"
    `),
  ]);
  const totals = totalsRows[0];
  const totalRevenue = Number(totals?.totalRevenue ?? 0);
  const refunds = Number(totals?.refundAmount ?? 0);
  const orderCount = Number(totals?.orderCount ?? 0n);
  const refundCount = Number(refundRows[0]?.count ?? 0n);
  response.json({ totalRevenue: round(totalRevenue), refundAmount: round(refunds), refundCount, refundUnits: Number(totals?.refundUnits ?? 0n), totalSold: Number(totals?.totalSold ?? 0n), peakHour: peakRows[0]?.hour ?? null, netRevenue: round(totalRevenue - refunds), orderCount, averageOrderValue: orderCount ? round((totalRevenue - refunds) / orderCount) : 0 });
}));

analyticsRoutes.get("/revenue-by-item", asyncHandler(async (request, response) => {
  const { paidOrdersCte } = await filters(request);
  response.json({ items: (await aggregateItems(paidOrdersCte)).sort((a, b) => b.revenue - a.revenue) });
}));

analyticsRoutes.get("/top-items", asyncHandler(async (request, response) => {
  const { paidOrdersCte } = await filters(request);
  const items = (await aggregateItems(paidOrdersCte)).map((item) => ({ ...item, quantity: Math.max(0, item.quantity - item.refundedQuantity) }));
  response.json({ items: items.sort((a, b) => b.quantity - a.quantity).slice(0, 10) });
}));

analyticsRoutes.get("/refunds-by-item", asyncHandler(async (request, response) => {
  const { paidOrdersCte } = await filters(request);
  const rows = await prisma.$queryRaw<Array<{ itemId: string; name: string; refundAmount: Prisma.Decimal; refundedQuantity: bigint; refundCount: bigint }>>(Prisma.sql`
    ${paidOrdersCte}
    SELECT mi."id" AS "itemId", mi."name",
      COALESCE(SUM(ri."amount"), 0) AS "refundAmount",
      COALESCE(SUM(ri."quantity"), 0)::bigint AS "refundedQuantity",
      COUNT(ri."id")::bigint AS "refundCount"
    FROM "RefundItem" AS ri
    INNER JOIN "Refund" AS r ON r."id" = ri."refundId"
    INNER JOIN paid_orders AS o ON o."id" = r."orderId"
    INNER JOIN "OrderItem" AS oi ON oi."id" = ri."orderItemId"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    WHERE r."status" = 'APPROVED'::"RefundStatus"
    GROUP BY mi."id", mi."name"
    ORDER BY SUM(ri."amount") DESC
  `);
  response.json({ items: rows.map((row) => ({ itemId: row.itemId, name: row.name, refundAmount: round(Number(row.refundAmount)), refundedQuantity: Number(row.refundedQuantity), refundCount: Number(row.refundCount) })) });
}));

analyticsRoutes.get("/revenue-timeline", asyncHandler(async (request, response) => {
  const { paidOrdersCte } = await filters(request);
  const offsetMinutes = restaurantOffsetMinutes();
  const rows = await prisma.$queryRaw<Array<{ date: string; revenue: Prisma.Decimal; refunds: Prisma.Decimal; orders: bigint }>>(Prisma.sql`
    ${paidOrdersCte}
    SELECT TO_CHAR((o."createdAt" AT TIME ZONE 'UTC') + (${offsetMinutes} * INTERVAL '1 minute'), 'YYYY-MM-DD') AS "date",
      COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "revenue",
      COALESCE(SUM(oi."refundedQuantity" * oi."unitPrice"), 0) AS "refunds",
      COUNT(DISTINCT o."id")::bigint AS "orders"
    FROM paid_orders AS o
    LEFT JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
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

async function aggregateItems(paidOrdersCte: Prisma.Sql, sortBy?: "quantity" | "revenue", limit?: number) {
  const orderBy = sortBy === "quantity"
    ? Prisma.sql`ORDER BY SUM(GREATEST(0, oi."quantity" - oi."refundedQuantity")) DESC, mi."name" ASC`
    : sortBy === "revenue"
      ? Prisma.sql`ORDER BY SUM(oi."quantity" * oi."unitPrice") DESC, mi."name" ASC`
      : Prisma.empty;
  const limitClause = limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty;
  const rows = await prisma.$queryRaw<Array<{ itemId: string; name: string; category: string; quantity: bigint; refundedQuantity: bigint; revenue: Prisma.Decimal; netRevenue: Prisma.Decimal; cost: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrdersCte}
    SELECT mi."id" AS "itemId", mi."name", c."name" AS "category",
      COALESCE(SUM(oi."quantity"), 0)::bigint AS "quantity",
      COALESCE(SUM(oi."refundedQuantity"), 0)::bigint AS "refundedQuantity",
      COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "revenue",
      COALESCE(SUM((oi."quantity" - oi."refundedQuantity") * oi."unitPrice"), 0) AS "netRevenue",
      COALESCE(SUM((oi."quantity" - oi."refundedQuantity") * oi."unitCost"), 0) AS "cost"
    FROM paid_orders AS o
    INNER JOIN "OrderItem" AS oi ON oi."orderId" = o."id"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
    GROUP BY mi."id", mi."name", c."name"
    ${orderBy}
    ${limitClause}
  `);
  return rows.map((row) => {
    const revenue = Number(row.revenue);
    const netRevenue = Number(row.netRevenue);
    return { itemId: row.itemId, name: row.name, category: row.category, quantity: Number(row.quantity), refundedQuantity: Number(row.refundedQuantity), revenue: round(revenue), netRevenue: round(netRevenue), cost: round(Number(row.cost)), refundAmount: round(revenue - netRevenue) };
  });
}

function round(value: number) { return Math.round(value * 100) / 100; }

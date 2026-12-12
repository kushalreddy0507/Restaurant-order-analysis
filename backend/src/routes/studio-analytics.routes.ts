import { Router } from "express";
import type { Request } from "express";
import { Prisma, Role } from "@prisma/client";
import { authenticate, requireRole } from "../middleware/auth";
import { registerAnalyticsCache } from "../lib/analytics-cache";
import { asyncHandler, HttpError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "./restaurant.routes";

export const studioAnalyticsRoutes = Router();
studioAnalyticsRoutes.use(authenticate, requireRole(Role.ADMIN, Role.MANAGER));

type Scope = { restaurantId: string | null; from: Date; toExclusive: Date; offsetMinutes: number };
function offsetMinutes() {
  const match = /^([+-])([0-9]{2}):([0-9]{2})$/.exec(process.env.RESTAURANT_UTC_OFFSET ?? "+05:30");
  if (!match) return 330;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function dateBoundary(value: string, exclusiveEnd = false) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  if (!match) throw new HttpError(400, "DATE_RANGE_INVALID", "Dates must use YYYY-MM-DD format.");
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new HttpError(400, "DATE_RANGE_INVALID", "Provide valid calendar dates.");
  if (exclusiveEnd) date.setUTCDate(date.getUTCDate() + 1);
  return new Date(date.getTime() - offsetMinutes() * 60_000);
}

async function parseScope(request: Request): Promise<Scope> {
  const key = String(request.query.restaurant_id ?? request.query.restaurantId ?? "").trim();
  const restaurant = key ? await resolveRestaurant(key) : null;
  if (key && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const fromText = request.query.from ? String(request.query.from) : undefined;
  const toText = request.query.to ? String(request.query.to) : undefined;
  const today = new Date(Date.now() + offsetMinutes() * 60_000).toISOString().slice(0, 10);
  const firstDefaultDay = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10);
  const from = fromText ? dateBoundary(fromText) : dateBoundary(firstDefaultDay);
  const toExclusive = toText ? dateBoundary(toText, true) : dateBoundary(today, true);
  if (from >= toExclusive) throw new HttpError(400, "DATE_RANGE_INVALID", "The start date must be on or before the end date.");
  return { restaurantId: restaurant?.id ?? null, from, toExclusive, offsetMinutes: offsetMinutes() };
}

function limitValue(request: Request, fallback = 10) {
  const raw = request.query.limit;
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 100) throw new HttpError(400, "LIMIT_INVALID", "Limit must be an integer from 1 to 100.");
  return value;
}

function paidOrders(scope: Scope) {
  const outlet = scope.restaurantId ? Prisma.sql`AND o."restaurantId" = ${scope.restaurantId}::uuid` : Prisma.empty;
  return Prisma.sql`
    WITH selected_orders AS (
      SELECT o."id", o."restaurantId", o."customerId", o."createdAt", o."totalAmount",
        o."createdAt" + (${scope.offsetMinutes} * INTERVAL '1 minute') AS "localCreatedAt"
      FROM "Order" AS o
      WHERE o."status" <> 'CANCELLED'::"OrderStatus"
        AND o."createdAt" >= ${scope.from}
        AND o."createdAt" < ${scope.toExclusive}
        ${outlet}
    ), paid_orders AS (
      SELECT o."id", o."restaurantId", o."customerId", o."createdAt", o."totalAmount", o."localCreatedAt",
        SUM(p."amount") AS "paidAmount"
      FROM selected_orders AS o
      INNER JOIN "Payment" AS p ON p."orderId" = o."id" AND p."status" = 'PAID'::"PaymentStatus"
      GROUP BY o."id", o."restaurantId", o."customerId", o."createdAt", o."totalAmount", o."localCreatedAt"
      HAVING SUM(p."amount") >= o."totalAmount"
    )
  `;
}

async function getSummary(scope: Scope) {
  const rows = await prisma.$queryRaw<Array<{ totalRevenue: Prisma.Decimal; totalOrders: bigint; paidOrderCount: bigint; averageOrderValue: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT COALESCE(SUM("paidAmount"), 0) AS "totalRevenue",
      (SELECT COUNT(*)::bigint FROM selected_orders) AS "totalOrders",
      COUNT(*)::bigint AS "paidOrderCount",
      COALESCE(SUM("paidAmount") / NULLIF(COUNT(*), 0), 0) AS "averageOrderValue"
    FROM paid_orders
  `);
  const row = rows[0];
  return { totalRevenue: Number(row?.totalRevenue ?? 0), totalOrders: Number(row?.totalOrders ?? 0n), paidOrderCount: Number(row?.paidOrderCount ?? 0n), averageOrderValue: Number(row?.averageOrderValue ?? 0) };
}

async function getDaily(scope: Scope) {
  return prisma.$queryRaw<Array<{ date: string; revenue: Prisma.Decimal; orderCount: bigint; salesRank: number }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT TO_CHAR(DATE_TRUNC('day', "localCreatedAt"), 'YYYY-MM-DD') AS "date",
      SUM("paidAmount") AS "revenue", COUNT(*)::bigint AS "orderCount",
      ROW_NUMBER() OVER (ORDER BY SUM("paidAmount") DESC, DATE_TRUNC('day', "localCreatedAt") ASC)::int AS "salesRank"
    FROM paid_orders
    GROUP BY DATE_TRUNC('day', "localCreatedAt")
    ORDER BY DATE_TRUNC('day', "localCreatedAt")
  `);
}

async function getMonthly(scope: Scope) {
  return prisma.$queryRaw<Array<{ month: string; revenue: Prisma.Decimal; orderCount: bigint; averageOrderValue: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT TO_CHAR(DATE_TRUNC('month', "localCreatedAt"), 'YYYY-MM') AS "month",
      SUM("paidAmount") AS "revenue", COUNT(*)::bigint AS "orderCount", AVG("paidAmount") AS "averageOrderValue"
    FROM paid_orders
    GROUP BY DATE_TRUNC('month', "localCreatedAt")
    ORDER BY DATE_TRUNC('month', "localCreatedAt")
  `);
}

async function getWeekdays(scope: Scope) {
  return prisma.$queryRaw<Array<{ weekday: number; weekdayName: string; revenue: Prisma.Decimal; orderCount: bigint; salesRank: number }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT EXTRACT(ISODOW FROM "localCreatedAt")::int AS "weekday",
      TO_CHAR("localCreatedAt", 'FMDay') AS "weekdayName",
      SUM("paidAmount") AS "revenue", COUNT(*)::bigint AS "orderCount",
      ROW_NUMBER() OVER (ORDER BY SUM("paidAmount") DESC, EXTRACT(ISODOW FROM "localCreatedAt") ASC)::int AS "salesRank"
    FROM paid_orders
    GROUP BY EXTRACT(ISODOW FROM "localCreatedAt"), TO_CHAR("localCreatedAt", 'FMDay')
    ORDER BY EXTRACT(ISODOW FROM "localCreatedAt")
  `);
}

async function getItems(scope: Scope, sort: "quantity" | "revenue", limit?: number) {
  const orderBy = sort === "quantity"
    ? Prisma.sql`ORDER BY SUM(oi."quantity") DESC, mi."name" ASC`
    : Prisma.sql`ORDER BY SUM(oi."quantity" * oi."unitPrice") DESC, mi."name" ASC`;
  const limitSql = limit === undefined ? Prisma.empty : Prisma.sql`LIMIT ${limit}`;
  return prisma.$queryRaw<Array<{ itemId: string; name: string; category: string; outlet: string; quantity: bigint; revenue: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT mi."id" AS "itemId", mi."name", c."name" AS "category", r."name" AS "outlet",
      COALESCE(SUM(oi."quantity"), 0)::bigint AS "quantity",
      COALESCE(SUM(oi."quantity" * oi."unitPrice"), 0) AS "revenue"
    FROM paid_orders AS po
    INNER JOIN "OrderItem" AS oi ON oi."orderId" = po."id"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
    INNER JOIN "Restaurant" AS r ON r."id" = po."restaurantId"
    GROUP BY mi."id", mi."name", c."name", r."name"
    ${orderBy}
    ${limitSql}
  `);
}

async function getRareItems(scope: Scope, limit: number) {
  const outletFilter = scope.restaurantId ? Prisma.sql`AND mi."restaurantId" = ${scope.restaurantId}::uuid` : Prisma.empty;
  return prisma.$queryRaw<Array<{ itemId: string; name: string; category: string; outlet: string; quantity: bigint; revenue: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT mi."id" AS "itemId", mi."name", c."name" AS "category", r."name" AS "outlet",
      COALESCE(SUM(oi."quantity") FILTER (WHERE po."id" IS NOT NULL), 0)::bigint AS "quantity",
      COALESCE(SUM(oi."quantity" * oi."unitPrice") FILTER (WHERE po."id" IS NOT NULL), 0) AS "revenue"
    FROM "MenuItem" AS mi
    INNER JOIN "Restaurant" AS r ON r."id" = mi."restaurantId"
    INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
    LEFT JOIN "OrderItem" AS oi ON oi."menuItemId" = mi."id"
    LEFT JOIN paid_orders AS po ON po."id" = oi."orderId"
    WHERE TRUE ${outletFilter}
    GROUP BY mi."id", mi."name", c."name", r."name"
    ORDER BY "quantity" ASC, "revenue" ASC, mi."name" ASC
    LIMIT ${limit}
  `);
}

async function getCategories(scope: Scope) {
  return prisma.$queryRaw<Array<{ category: string; quantity: bigint; revenue: Prisma.Decimal; quantityRank: number; revenueRank: number }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT c."name" AS "category", SUM(oi."quantity")::bigint AS "quantity",
      SUM(oi."quantity" * oi."unitPrice") AS "revenue",
      ROW_NUMBER() OVER (ORDER BY SUM(oi."quantity") DESC, c."name" ASC)::int AS "quantityRank",
      ROW_NUMBER() OVER (ORDER BY SUM(oi."quantity" * oi."unitPrice") DESC, c."name" ASC)::int AS "revenueRank"
    FROM paid_orders AS po
    INNER JOIN "OrderItem" AS oi ON oi."orderId" = po."id"
    INNER JOIN "MenuItem" AS mi ON mi."id" = oi."menuItemId"
    INNER JOIN "Category" AS c ON c."id" = mi."categoryId"
    GROUP BY c."name"
    ORDER BY "quantity" DESC, "revenue" DESC
  `);
}

async function getTopCustomers(scope: Scope, limit = 10) {
  return prisma.$queryRaw<Array<{ customerId: string; name: string; phone: string | null; email: string | null; orderCount: bigint; totalSpend: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders(scope)}
    SELECT c."id" AS "customerId", c."name", c."phone", c."email",
      COUNT(so."id")::bigint AS "orderCount", COALESCE(SUM(po."paidAmount"), 0) AS "totalSpend"
    FROM selected_orders AS so
    INNER JOIN "Customer" AS c ON c."id" = so."customerId"
    LEFT JOIN paid_orders AS po ON po."id" = so."id"
    GROUP BY c."id", c."name", c."phone", c."email"
    ORDER BY "orderCount" DESC, "totalSpend" DESC, c."name" ASC
    LIMIT ${limit}
  `);
}

async function getOutletComparison(scope: Scope) {
  return prisma.$queryRaw<Array<{ restaurantId: string; slug: string; restaurant: string; orderCount: bigint; revenue: Prisma.Decimal; revenueShare: Prisma.Decimal; orderShare: Prisma.Decimal }>>(Prisma.sql`
    ${paidOrders({ ...scope, restaurantId: null })}
    , outlet_totals AS (
      SELECT so."restaurantId", COUNT(*)::bigint AS "orderCount", COALESCE(SUM(po."paidAmount"), 0) AS "revenue"
      FROM selected_orders AS so
      LEFT JOIN paid_orders AS po ON po."id" = so."id"
      GROUP BY so."restaurantId"
    ), totals AS (
      SELECT COALESCE(SUM("revenue"), 0) AS "revenue", COALESCE(SUM("orderCount"), 0) AS "orderCount" FROM outlet_totals
    )
    SELECT r."id" AS "restaurantId", r."slug", r."name" AS "restaurant",
      COALESCE(ot."orderCount", 0)::bigint AS "orderCount", COALESCE(ot."revenue", 0) AS "revenue",
      CASE WHEN totals."revenue" = 0 THEN 0 ELSE ROUND(COALESCE(ot."revenue", 0) * 100 / totals."revenue", 2) END AS "revenueShare",
      CASE WHEN totals."orderCount" = 0 THEN 0 ELSE ROUND(COALESCE(ot."orderCount", 0) * 100.0 / totals."orderCount", 2) END AS "orderShare"
    FROM "Restaurant" AS r
    LEFT JOIN outlet_totals AS ot ON ot."restaurantId" = r."id"
    CROSS JOIN totals
    ORDER BY r."name" ASC
  `);
}

async function overview(scope: Scope, rareLimit: number) {
  const [summary, dailyRevenue, monthlyRevenue, weekdaySales, revenueByItem, rareItems, categoryPopularity, topCustomers, outletComparison] = await Promise.all([
    getSummary(scope), getDaily(scope), getMonthly(scope), getWeekdays(scope), getItems(scope, "revenue"),
    getRareItems(scope, rareLimit), getCategories(scope), getTopCustomers(scope), getOutletComparison(scope),
  ]);
  const numeric = <T extends Record<string, unknown>>(rows: T[], fields: string[]) => rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, fields.includes(key) ? Number(value) : value])) as T);
  const dayRows = numeric(dailyRevenue as unknown as Array<Record<string, unknown>>, ["revenue", "orderCount", "salesRank"]);
  const monthRows = numeric(monthlyRevenue as unknown as Array<Record<string, unknown>>, ["revenue", "orderCount", "averageOrderValue"]);
  const weekdayRows = numeric(weekdaySales as unknown as Array<Record<string, unknown>>, ["weekday", "revenue", "orderCount", "salesRank"]);
  const revenueRows = numeric(revenueByItem as unknown as Array<Record<string, unknown>>, ["quantity", "revenue"]) as Array<{ itemId: string; name: string; category: string; outlet: string; quantity: number; revenue: number }>;
  const topItemRows = [...revenueRows].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name)).slice(0, 10);
  const rareRows = numeric(rareItems as unknown as Array<Record<string, unknown>>, ["quantity", "revenue"]);
  const categoryRows = numeric(categoryPopularity as unknown as Array<Record<string, unknown>>, ["quantity", "revenue", "quantityRank", "revenueRank"]);
  const customerRows = numeric((topCustomers as unknown as Array<Record<string, unknown>>), ["orderCount", "totalSpend"]);
  const outletRows = numeric(outletComparison as unknown as Array<Record<string, unknown>>, ["orderCount", "revenue", "revenueShare", "orderShare"]);
  return {
    summary,
    dailyRevenue: dayRows,
    monthlyRevenue: monthRows,
    weekdaySales: weekdayRows,
    bestDate: dayRows.find((row) => row.salesRank === 1) ?? null,
    bestWeekday: weekdayRows.find((row) => row.salesRank === 1) ?? null,
    topItems: topItemRows,
    revenueByItem: revenueRows,
    rareItems: rareRows,
    categoryPopularity: categoryRows,
    topCustomers: customerRows,
    outletComparison: outletRows,
  };
}

type StudioOverviewPayload = Awaited<ReturnType<typeof overview>>;
const studioCache = new Map<string, { expiresAt: number; data?: StudioOverviewPayload; pending?: Promise<StudioOverviewPayload> }>();
registerAnalyticsCache(studioCache);
const STUDIO_CACHE_TTL_MS = 15_000;

function cachedStudio(key: string, load: () => Promise<StudioOverviewPayload>, force: boolean) {
  const now = Date.now();
  const cached = studioCache.get(key);
  if (!force && cached?.data && cached.expiresAt > now) return Promise.resolve(cached.data);
  if (!force && cached?.pending) return cached.pending;
  const pending = load().then((data) => {
    studioCache.set(key, { data, expiresAt: Date.now() + STUDIO_CACHE_TTL_MS });
    if (studioCache.size > 64) {
      for (const [cacheKey, entry] of studioCache) if (entry.expiresAt <= Date.now()) studioCache.delete(cacheKey);
      while (studioCache.size > 64) studioCache.delete(studioCache.keys().next().value!);
    }
    return data;
  }).catch((error) => { studioCache.delete(key); throw error; });
  studioCache.set(key, { expiresAt: 0, data: cached?.data, pending });
  return pending;
}

studioAnalyticsRoutes.get("/studio", asyncHandler(async (request, response) => {
  const scope = await parseScope(request);
  const limit = limitValue(request);
  const key = [scope.restaurantId ?? "all", scope.from.toISOString(), scope.toExclusive.toISOString(), limit].join("|");
  response.json(await cachedStudio(key, () => overview(scope, limit), request.query.refresh === "1"));
}));

studioAnalyticsRoutes.get("/summary", asyncHandler(async (request, response) => response.json(await getSummary(await parseScope(request)))));
studioAnalyticsRoutes.get("/top-items", asyncHandler(async (request, response) => {
  const scope = await parseScope(request);
  const rows = await getItems(scope, "quantity", 10);
  response.json({ items: rows.map((row) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) })) });
}));
studioAnalyticsRoutes.get("/revenue-by-item", asyncHandler(async (request, response) => {
  const rows = await getItems(await parseScope(request), "revenue");
  response.json({ items: rows.map((row) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) })) });
}));
studioAnalyticsRoutes.get("/rare-items", asyncHandler(async (request, response) => {
  const rows = await getRareItems(await parseScope(request), limitValue(request));
  response.json({ items: rows.map((row) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) })) });
}));
studioAnalyticsRoutes.get("/sales-by-day", asyncHandler(async (request, response) => {
  const scope = await parseScope(request);
  const [daily, weekdays] = await Promise.all([getDaily(scope), getWeekdays(scope)]);
  const byDate = daily.map((row) => ({ ...row, revenue: Number(row.revenue), orderCount: Number(row.orderCount), salesRank: Number(row.salesRank) }));
  const byWeekday = weekdays.map((row) => ({ ...row, revenue: Number(row.revenue), orderCount: Number(row.orderCount), salesRank: Number(row.salesRank) }));
  response.json({
    byDate,
    byWeekday,
    bestDate: byDate.find((row) => row.salesRank === 1) ?? null,
    bestWeekday: byWeekday.find((row) => row.salesRank === 1) ?? null,
  });
}));
studioAnalyticsRoutes.get("/popular-category", asyncHandler(async (request, response) => {
  const rows = await getCategories(await parseScope(request));
  response.json({ categories: rows.map((row) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue), quantityRank: Number(row.quantityRank), revenueRank: Number(row.revenueRank) })) });
}));
studioAnalyticsRoutes.get("/revenue-breakdown", asyncHandler(async (request, response) => {
  const scope = await parseScope(request);
  const [summary, daily, monthly] = await Promise.all([getSummary(scope), getDaily(scope), getMonthly(scope)]);
  response.json({ summary, daily: daily.map((row) => ({ ...row, revenue: Number(row.revenue), orderCount: Number(row.orderCount) })), monthly: monthly.map((row) => ({ ...row, revenue: Number(row.revenue), orderCount: Number(row.orderCount), averageOrderValue: Number(row.averageOrderValue) })) });
}));
studioAnalyticsRoutes.get("/top-customers", asyncHandler(async (request, response) => {
  const rows = await getTopCustomers(await parseScope(request), limitValue(request));
  response.json({ customers: rows.map((row) => ({ ...row, orderCount: Number(row.orderCount), totalSpend: Number(row.totalSpend) })) });
}));
studioAnalyticsRoutes.get("/outlet-comparison", asyncHandler(async (request, response) => {
  const rows = await getOutletComparison(await parseScope(request));
  response.json({ outlets: rows.map((row) => ({ ...row, orderCount: Number(row.orderCount), revenue: Number(row.revenue), revenueShare: Number(row.revenueShare), orderShare: Number(row.orderShare) })) });
}));

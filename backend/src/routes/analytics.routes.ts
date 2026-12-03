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

function localDay(value: Date) {
  return new Date(value.getTime() + restaurantOffsetMinutes() * 60_000).toISOString().slice(0, 10);
}

function localHour(value: Date) {
  return new Date(value.getTime() + restaurantOffsetMinutes() * 60_000).getUTCHours();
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
  return { restaurant, fromValue, toExclusive, where };
}

async function orderRows(where: Prisma.OrderWhereInput) {
  return prisma.order.findMany({ where, select: { id: true, createdAt: true, status: true, mode: true, type: true, items: { select: { quantity: true, refundedQuantity: true, unitPrice: true, unitCost: true, menuItemId: true, menuItem: { select: { name: true, category: { select: { name: true } } } } } } } });
}

analyticsRoutes.get("/summary", asyncHandler(async (request, response) => {
  const { where } = await filters(request);
  const orders = await orderRows(where);
  const totalRevenue = orders.reduce((sum, order) => sum + order.items.reduce((value, item) => value + item.quantity * Number(item.unitPrice), 0), 0);
  const refunds = orders.reduce((sum, order) => sum + order.items.reduce((value, item) => value + item.refundedQuantity * Number(item.unitPrice), 0), 0);
  const refundCount = await prisma.refund.count({ where: { status: "APPROVED", order: { ...where } } });
  const hourCounts = new Map<number, number>();
  for (const order of orders) hourCounts.set(localHour(order.createdAt), (hourCounts.get(localHour(order.createdAt)) ?? 0) + 1);
  const peakHour = [...hourCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const totalSold = orders.reduce((sum, order) => sum + order.items.reduce((value, item) => value + Math.max(0, item.quantity - item.refundedQuantity), 0), 0);
  const refundUnits = orders.reduce((sum, order) => sum + order.items.reduce((value, item) => value + item.refundedQuantity, 0), 0);
  response.json({ totalRevenue: round(totalRevenue), refundAmount: round(refunds), refundCount, refundUnits, totalSold, peakHour, netRevenue: round(totalRevenue - refunds), orderCount: orders.length, averageOrderValue: orders.length ? round((totalRevenue - refunds) / orders.length) : 0 });
}));

analyticsRoutes.get("/revenue-by-item", asyncHandler(async (request, response) => {
  const { where } = await filters(request);
  const orders = await orderRows(where);
  response.json({ items: aggregateItems(orders).sort((a, b) => b.revenue - a.revenue) });
}));

analyticsRoutes.get("/top-items", asyncHandler(async (request, response) => {
  const { where } = await filters(request);
  const orders = await orderRows(where);
  const items = aggregateItems(orders).map((item) => ({ ...item, quantity: Math.max(0, item.quantity - item.refundedQuantity) }));
  response.json({ items: items.sort((a, b) => b.quantity - a.quantity).slice(0, 10) });
}));

analyticsRoutes.get("/refunds-by-item", asyncHandler(async (request, response) => {
  const { where } = await filters(request);
  const map = new Map<string, { itemId: string; name: string; refundAmount: number; refundedQuantity: number; refundCount: number }>();
  const refunds = await prisma.refundItem.findMany({
    where: { refund: { status: "APPROVED", order: where } },
    select: { quantity: true, amount: true, orderItem: { select: { menuItemId: true, menuItem: { select: { name: true } } } } },
  });
  for (const refund of refunds) {
    const itemId = refund.orderItem.menuItemId;
    const row = map.get(itemId) ?? { itemId, name: refund.orderItem.menuItem.name, refundAmount: 0, refundedQuantity: 0, refundCount: 0 };
    row.refundAmount += Number(refund.amount);
    row.refundedQuantity += refund.quantity;
    row.refundCount += 1;
    map.set(itemId, row);
  }
  response.json({ items: [...map.values()].map((row) => ({ ...row, refundAmount: round(row.refundAmount) })).sort((a, b) => b.refundAmount - a.refundAmount) });
}));

analyticsRoutes.get("/revenue-timeline", asyncHandler(async (request, response) => {
  const { where } = await filters(request);
  const orders = await orderRows(where);
  const timeline = new Map<string, { date: string; revenue: number; refunds: number; orders: number }>();
  for (const order of orders) {
    const date = localDay(order.createdAt);
    const point = timeline.get(date) ?? { date, revenue: 0, refunds: 0, orders: 0 };
    point.orders += 1;
    for (const item of order.items) { point.revenue += item.quantity * Number(item.unitPrice); point.refunds += item.refundedQuantity * Number(item.unitPrice); }
    timeline.set(date, point);
  }
  response.json({ timeline: [...timeline.values()].sort((a, b) => a.date.localeCompare(b.date)).map((point) => ({ ...point, revenue: round(point.revenue), refunds: round(point.refunds), netRevenue: round(point.revenue - point.refunds) })) });
}));

analyticsRoutes.get("/stock", asyncHandler(async (request, response) => {
  const { restaurant, where } = await filters(request);
  const items = await prisma.menuItem.findMany({ where: restaurant ? { restaurantId: restaurant.id } : {}, include: { category: { select: { name: true } }, stockLogs: { where: { kind: "PURCHASE" }, select: { delta: true } } }, orderBy: { name: "asc" } });
  const sales = await prisma.orderItem.findMany({
    where: { menuItemId: { in: items.map((item) => item.id) }, order: where },
    select: { menuItemId: true, quantity: true, refundedQuantity: true, unitCost: true },
  });
  const usage = new Map<string, { grossSold: number; refunded: number; amountSpent: number }>();
  for (const line of sales) {
    const row = usage.get(line.menuItemId) ?? { grossSold: 0, refunded: 0, amountSpent: 0 };
    const used = Math.max(0, line.quantity - line.refundedQuantity);
    row.grossSold += line.quantity;
    row.refunded += line.refundedQuantity;
    row.amountSpent += used * Number(line.unitCost);
    usage.set(line.menuItemId, row);
  }
  const out = items.map((item) => {
    const soldRows = usage.get(item.id) ?? { grossSold: 0, refunded: 0, amountSpent: 0 };
    const grossSold = soldRows.grossSold;
    const refunded = soldRows.refunded;
    const purchased = item.openingStock + item.stockLogs.reduce((sum, log) => sum + Math.max(0, log.delta), 0);
    return { itemId: item.id, name: item.name, category: item.category.name, openingStock: item.openingStock, sold: Math.max(0, grossSold - refunded), remaining: item.stockQuantity, amountSpent: round(soldRows.amountSpent), stockPurchaseValue: round(purchased * Number(item.cost)), lowStock: item.stockQuantity <= item.lowStockAt };
  });
  response.json({ items: out });
}));

function round(value: number) { return Math.round(value * 100) / 100; }

function aggregateItems(orders: Awaited<ReturnType<typeof orderRows>>) {
  const map = new Map<string, { itemId: string; name: string; category: string; quantity: number; refundedQuantity: number; revenue: number; netRevenue: number; cost: number }>();
  for (const order of orders) for (const line of order.items) {
    const row = map.get(line.menuItemId) ?? { itemId: line.menuItemId, name: line.menuItem.name, category: line.menuItem.category.name, quantity: 0, refundedQuantity: 0, revenue: 0, netRevenue: 0, cost: 0 };
    row.quantity += line.quantity; row.refundedQuantity += line.refundedQuantity; row.revenue += line.quantity * Number(line.unitPrice); row.netRevenue += (line.quantity - line.refundedQuantity) * Number(line.unitPrice); row.cost += (line.quantity - line.refundedQuantity) * Number(line.unitCost); map.set(line.menuItemId, row);
  }
  return [...map.values()].map((row) => ({ ...row, revenue: round(row.revenue), netRevenue: round(row.netRevenue), cost: round(row.cost), refundAmount: round(row.revenue - row.netRevenue) }));
}

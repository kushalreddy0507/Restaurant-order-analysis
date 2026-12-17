import { Router } from "express";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";

type RestaurantRecord = NonNullable<Awaited<ReturnType<typeof prisma.restaurant.findUnique>>>;
const RESTAURANT_CACHE_TTL_MS = 30_000;
const restaurantCache = new Map<string, { value: RestaurantRecord; expiresAt: number }>();

export function invalidateRestaurantCache() {
  restaurantCache.clear();
}

export const restaurantRoutes = Router();
export const menuRoutes = Router();
export const favouriteRoutes = Router();

const restaurantSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60),
  name: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  location: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().min(7).max(24).nullable().optional(),
  hasBar: z.boolean(),
  description: z.string().trim().max(300),
  mark: z.string().trim().max(8),
  tone: z.string().trim().max(24),
});
const restaurantCreateSchema = restaurantSchema.extend({
  hasBar: restaurantSchema.shape.hasBar.default(false), description: restaurantSchema.shape.description.default(""),
  mark: restaurantSchema.shape.mark.default(""), tone: restaurantSchema.shape.tone.default("sage"),
});

const favSchema = z.object({ restaurantId: z.string().min(1), menuItemId: z.string().uuid() });

export async function resolveRestaurant(restaurantKey: string) {
  const now = Date.now();
  const cached = restaurantCache.get(restaurantKey);
  if (cached && cached.expiresAt > now) return cached.value;

  const bySlug = await prisma.restaurant.findUnique({ where: { slug: restaurantKey } });
  const resolved = bySlug ?? (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(restaurantKey)
    ? await prisma.restaurant.findUnique({ where: { id: restaurantKey } })
    : null);

  if (resolved) {
    const expiresAt = now + RESTAURANT_CACHE_TTL_MS;
    restaurantCache.set(resolved.slug, { value: resolved, expiresAt });
    restaurantCache.set(resolved.id, { value: resolved, expiresAt });
  }
  return resolved;
}

function restaurantCard(restaurant: { id: string; slug: string; name: string; city: string; location: string | null; phone: string | null; hasBar: boolean; description: string; mark: string; tone: string }) {
  return { id: restaurant.slug, name: restaurant.name, city: restaurant.city, location: restaurant.location ?? restaurant.city, address: restaurant.location, phone: restaurant.phone, hasBar: restaurant.hasBar, description: restaurant.description, mark: restaurant.mark, tone: restaurant.tone };
}

restaurantRoutes.use(authenticate);
restaurantRoutes.get("/", asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 50, 100);
  const where: Prisma.RestaurantWhereInput = request.auth?.role === Role.CUSTOMER ? {} : {};
  const rows = await prisma.restaurant.findMany({ where, orderBy: { name: "asc" }, skip, take: limit });
  const total = skip > 0 || rows.length === limit ? await prisma.restaurant.count({ where }) : rows.length;
  response.json({ restaurants: rows.map(restaurantCard), pagination: pageMeta(page, limit, total) });
}));

restaurantRoutes.post("/", requireRole(Role.ADMIN, Role.MANAGER), validateBody(restaurantCreateSchema), asyncHandler(async (request, response) => {
  const restaurant = await prisma.restaurant.create({ data: request.body });
  invalidateRestaurantCache();
  response.status(201).json({ restaurant: restaurantCard(restaurant) });
}));

restaurantRoutes.patch("/:restaurantId", requireRole(Role.ADMIN, Role.MANAGER), validateBody(restaurantSchema.partial().refine((value) => Object.keys(value).length > 0)), asyncHandler(async (request, response) => {
  const existing = await resolveRestaurant(request.params.restaurantId);
  if (!existing) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const restaurant = await prisma.restaurant.update({ where: { id: existing.id }, data: request.body });
  invalidateRestaurantCache();
  response.json({ restaurant: restaurantCard(restaurant) });
}));

restaurantRoutes.delete("/:restaurantId", requireRole(Role.ADMIN), asyncHandler(async (request, response) => {
  const existing = await resolveRestaurant(request.params.restaurantId);
  if (!existing) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const orders = await prisma.order.count({ where: { restaurantId: existing.id } });
  if (orders) throw new HttpError(409, "RESTAURANT_HAS_ORDERS", "An outlet with order history cannot be deleted.");
  await prisma.restaurant.delete({ where: { id: existing.id } });
  invalidateRestaurantCache();
  response.json({ ok: true });
}));

restaurantRoutes.get("/:restaurantId/menu", asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.params.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const search = String(request.query.search ?? "").trim();
  const category = String(request.query.category ?? "").trim();
  const veg = request.query.veg === "true" ? true : request.query.veg === "false" ? false : undefined;
  const minimum = Number(request.query.minPrice);
  const maximum = Number(request.query.maxPrice);
  const where: Prisma.MenuItemWhereInput = {
    restaurantId: restaurant.id,
    isActive: true,
    ...(restaurant.hasBar ? {} : { isAlcoholic: false }),
    ...(category && category !== "All categories" ? { category: { name: { equals: category, mode: "insensitive" } } } : {}),
    ...(veg === undefined ? {} : { isVeg: veg }),
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    ...(Number.isFinite(minimum) || Number.isFinite(maximum) ? { price: { ...(Number.isFinite(minimum) ? { gte: minimum } : {}), ...(Number.isFinite(maximum) ? { lte: maximum } : {}) } } : {}),
  };
  const { page, limit, skip } = pagination(request, 100, 250);
  const rows = await prisma.menuItem.findMany({ where, orderBy: [{ category: { name: "asc" } }, { name: "asc" }], skip, take: limit, include: { category: { select: { name: true } } } });
  const total = skip > 0 || rows.length === limit ? await prisma.menuItem.count({ where }) : rows.length;
  response.json({ items: rows.map((item) => ({ id: item.id, restaurantId: restaurant.slug, name: item.name, description: item.description, category: item.category.name, price: Number(item.price), costPrice: Number(item.cost), stockQuantity: item.stockQuantity, openingStock: item.openingStock, tags: item.tags, dietaryTags: item.dietaryTags, allergens: item.allergens, allergenInfoVerified: item.allergenInfoVerified, isVeg: item.isVeg, isBar: item.isAlcoholic, emoji: item.isAlcoholic ? "🥃" : item.isVeg ? "🥗" : "🍽️" })), pagination: pageMeta(page, limit, total) });
}));

restaurantRoutes.get("/:restaurantId/tables", asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.params.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const now = new Date();
  const [tables, activeReservations] = await Promise.all([
    prisma.restaurantTable.findMany({ where: { restaurantId: restaurant.id, isActive: true }, orderBy: [{ capacity: "asc" }, { label: "asc" }], select: { id: true, label: true, capacity: true } }),
    prisma.reservation.findMany({ where: { restaurantId: restaurant.id, status: { in: ["RESERVED", "OCCUPIED"] }, startAt: { lte: now }, endAt: { gt: now } }, select: { tableId: true, status: true } }),
  ]);
  const statusByTable = new Map<string, string>();
  for (const reservation of activeReservations) {
    if (reservation.status === "OCCUPIED" || !statusByTable.has(reservation.tableId)) statusByTable.set(reservation.tableId, reservation.status);
  }
  response.json({ tables: tables.map((table) => ({ ...table, status: statusByTable.get(table.id) === "OCCUPIED" ? "OCCUPIED" : statusByTable.has(table.id) ? "RESERVED" : "AVAILABLE" })) });
}));

restaurantRoutes.get("/:restaurantId", asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.params.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  response.json({ restaurant: restaurantCard(restaurant) });
}));

menuRoutes.use(authenticate);
menuRoutes.get("/favourites-by-customers", asyncHandler(async (request, response) => {
  const restaurantKey = String(request.query.restaurantId ?? "");
  if (!restaurantKey) throw new HttpError(400, "RESTAURANT_REQUIRED", "Provide restaurantId.");
  const restaurant = await resolveRestaurant(restaurantKey);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const stats = await prisma.orderItem.groupBy({ by: ["menuItemId"], where: { order: { restaurantId: restaurant.id, status: { not: "CANCELLED" } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 10 });
  const ids = stats.map((item) => item.menuItemId);
  const items = await prisma.menuItem.findMany({ where: { id: { in: ids }, isActive: true, ...(restaurant.hasBar ? {} : { isAlcoholic: false }) }, include: { category: { select: { name: true } } } });
  const byId = new Map(items.map((item) => [item.id, item]));
  response.json({ items: stats.map((stat) => ({ item: byId.get(stat.menuItemId), orderCount: stat._sum.quantity ?? 0 })).filter((row) => row.item).map(({ item, orderCount }) => ({ id: item!.id, restaurantId: restaurant.slug, name: item!.name, description: item!.description, category: item!.category.name, price: Number(item!.price), costPrice: Number(item!.cost), stockQuantity: item!.stockQuantity, openingStock: item!.openingStock, tags: [...item!.tags, "Customer Favourite"], dietaryTags: item!.dietaryTags, allergens: item!.allergens, allergenInfoVerified: item!.allergenInfoVerified, isVeg: item!.isVeg, isBar: item!.isAlcoholic, orderCount })) });
}));

menuRoutes.get("/specials", asyncHandler(async (request, response) => {
  const restaurantKey = String(request.query.restaurantId ?? "");
  if (!restaurantKey) throw new HttpError(400, "RESTAURANT_REQUIRED", "Provide restaurantId.");
  const restaurant = await resolveRestaurant(restaurantKey);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const rows = await prisma.menuItem.findMany({ where: { restaurantId: restaurant.id, isActive: true, tags: { hasSome: ["Restaurant Special", "Chef's Special"] }, ...(restaurant.hasBar ? {} : { isAlcoholic: false }) }, include: { category: { select: { name: true } } }, orderBy: { name: "asc" } });
  response.json({ items: rows.map((item) => ({ id: item.id, restaurantId: restaurant.slug, name: item.name, description: item.description, category: item.category.name, price: Number(item.price), costPrice: Number(item.cost), stockQuantity: item.stockQuantity, openingStock: item.openingStock, tags: item.tags, dietaryTags: item.dietaryTags, allergens: item.allergens, allergenInfoVerified: item.allergenInfoVerified, isVeg: item.isVeg, isBar: item.isAlcoholic })) });
}));

favouriteRoutes.use(authenticate);
favouriteRoutes.get("/", asyncHandler(async (request, response) => {
  const restaurantKey = request.query.restaurantId ? String(request.query.restaurantId) : undefined;
  const restaurant = restaurantKey ? await resolveRestaurant(restaurantKey) : null;
  if (restaurantKey && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const rows = await prisma.favourite.findMany({ where: { userId: request.auth!.userId, ...(restaurant ? { restaurantId: restaurant.id } : {}) }, select: { menuItemId: true, restaurantId: true, createdAt: true } });
  response.json({ favourites: rows.map((row) => row.menuItemId) });
}));

favouriteRoutes.post("/", validateBody(favSchema), asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.body.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const item = await prisma.menuItem.findFirst({ where: { id: request.body.menuItemId, restaurantId: restaurant.id, isActive: true, ...(restaurant.hasBar ? {} : { isAlcoholic: false }) } });
  if (!item) throw new HttpError(404, "MENU_ITEM_NOT_FOUND", "Menu item not found.");
  await prisma.favourite.upsert({ where: { userId_menuItemId: { userId: request.auth!.userId, menuItemId: item.id } }, create: { userId: request.auth!.userId, restaurantId: restaurant.id, menuItemId: item.id }, update: {} });
  response.status(201).json({ ok: true, menuItemId: item.id });
}));

favouriteRoutes.delete("/:menuItemId", asyncHandler(async (request, response) => {
  await prisma.favourite.deleteMany({ where: { userId: request.auth!.userId, menuItemId: request.params.menuItemId } });
  response.json({ ok: true });
}));

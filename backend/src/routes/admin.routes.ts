import { Router } from "express";
import { Role, StockChangeType } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "./restaurant.routes";

export const adminRoutes = Router();

const menuSchema = z.object({ restaurantId: z.string().min(1), name: z.string().trim().min(2).max(100), category: z.string().trim().min(2).max(60), price: z.coerce.number().nonnegative().max(100000), costPrice: z.coerce.number().nonnegative().max(100000), isVeg: z.boolean(), isAlcoholic: z.boolean(), isActive: z.boolean(), tags: z.array(z.string().trim().min(1).max(40)).max(10), dietaryTags: z.array(z.string().trim().min(1).max(40)).max(12), allergens: z.array(z.string().trim().min(1).max(40)).max(20), allergenInfoVerified: z.boolean(), stockQuantity: z.coerce.number().int().nonnegative(), openingStock: z.coerce.number().int().nonnegative(), lowStockAt: z.coerce.number().int().nonnegative(), description: z.string().trim().max(300).optional() });
const menuCreateSchema = menuSchema.extend({
  isVeg: menuSchema.shape.isVeg.default(true), isAlcoholic: menuSchema.shape.isAlcoholic.default(false), isActive: menuSchema.shape.isActive.default(true),
  tags: menuSchema.shape.tags.default([]), stockQuantity: menuSchema.shape.stockQuantity.default(0), openingStock: menuSchema.shape.openingStock.default(0), lowStockAt: menuSchema.shape.lowStockAt.default(10),
  dietaryTags: menuSchema.shape.dietaryTags.default([]), allergens: menuSchema.shape.allergens.default([]), allergenInfoVerified: menuSchema.shape.allergenInfoVerified.default(false),
});
const menuPatchSchema = menuSchema.omit({ restaurantId: true }).partial().refine((value) => Object.keys(value).length > 0, "Provide at least one field.");
const stockSchema = z.object({ delta: z.coerce.number().int().refine((value) => value !== 0), kind: z.enum(["PURCHASE", "ADJUSTMENT"]), reason: z.string().trim().min(3).max(200) });
const tableSchema = z.object({ restaurantId: z.string().min(1), label: z.string().trim().min(1).max(30), capacity: z.coerce.number().int().min(1).max(30) });

adminRoutes.use(authenticate);

adminRoutes.get("/menu-items", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 50, 200);
  const where = typeof request.query.restaurantId === "string" && request.query.restaurantId ? { restaurant: { slug: request.query.restaurantId } } : {};
  const [items, total] = await Promise.all([
    prisma.menuItem.findMany({ where, orderBy: [{ restaurant: { name: "asc" } }, { category: { name: "asc" } }, { name: "asc" }, { id: "asc" }], skip, take: limit, include: { restaurant: { select: { slug: true, name: true } }, category: { select: { name: true } } } }),
    prisma.menuItem.count({ where }),
  ]);
  response.json({ items: items.map((item) => ({ ...item, price: Number(item.price), costPrice: Number(item.cost), cost: undefined, restaurantId: item.restaurant?.slug, restaurantName: item.restaurant?.name, category: item.category.name })), pagination: pageMeta(page, limit, total) });
}));

adminRoutes.post("/menu-items", requireRole(Role.ADMIN, Role.MANAGER), validateBody(menuCreateSchema), asyncHandler(async (request, response) => {
  const { restaurantId, category: categoryName, costPrice, ...menu } = request.body as z.infer<typeof menuCreateSchema>;
  const restaurant = await resolveRestaurant(restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  if (request.body.isAlcoholic && !restaurant.hasBar) throw new HttpError(400, "BAR_NOT_AVAILABLE", "This restaurant does not have a bar.");
  const item = await prisma.$transaction(async (tx) => {
    const category = await tx.category.upsert({ where: { name: categoryName }, create: { name: categoryName }, update: {} });
    return tx.menuItem.create({ data: { ...menu, restaurantId: restaurant.id, categoryId: category.id, cost: costPrice }, include: { category: true } });
  });
  response.status(201).json({ item: { ...item, price: Number(item.price), costPrice: Number(item.cost), category: item.category.name } });
}));

adminRoutes.patch("/menu-items/:id", requireRole(Role.ADMIN, Role.MANAGER), validateBody(menuPatchSchema), asyncHandler(async (request, response) => {
  const existing = await prisma.menuItem.findUnique({ where: { id: request.params.id }, include: { restaurant: true } });
  if (!existing) throw new HttpError(404, "MENU_ITEM_NOT_FOUND", "Menu item not found.");
  if (request.body.isAlcoholic && !existing.restaurant?.hasBar) throw new HttpError(400, "BAR_NOT_AVAILABLE", "This restaurant does not have a bar.");
  const { category, costPrice, ...data } = request.body as z.infer<typeof menuPatchSchema>;
  const item = await prisma.$transaction(async (tx) => {
    const categoryRecord = category ? await tx.category.upsert({ where: { name: category }, create: { name: category }, update: {} }) : undefined;
    return tx.menuItem.update({ where: { id: existing.id }, data: { ...data, ...(costPrice === undefined ? {} : { cost: costPrice }), ...(categoryRecord ? { categoryId: categoryRecord.id } : {}) }, include: { category: true } });
  });
  response.json({ item: { ...item, price: Number(item.price), costPrice: Number(item.cost), category: item.category.name } });
}));

adminRoutes.delete("/menu-items/:id", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  await prisma.menuItem.update({ where: { id: request.params.id }, data: { isActive: false } });
  response.json({ ok: true, message: "Menu item archived; historic orders are retained." });
}));

adminRoutes.patch("/menu-items/:id/stock", requireRole(Role.ADMIN, Role.MANAGER), validateBody(stockSchema), asyncHandler(async (request, response) => {
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.menuItem.findUnique({ where: { id: request.params.id } });
    if (!item) throw new HttpError(404, "MENU_ITEM_NOT_FOUND", "Menu item not found.");
    if (item.stockQuantity + request.body.delta < 0) throw new HttpError(409, "STOCK_UNDERFLOW", "Stock cannot be reduced below zero.");
    const updated = await tx.menuItem.update({ where: { id: item.id }, data: { stockQuantity: { increment: request.body.delta } } });
    await tx.stockLog.create({ data: { menuItemId: item.id, kind: request.body.kind as StockChangeType, delta: request.body.delta, reason: request.body.reason } });
    return updated;
  }, { isolationLevel: "Serializable" });
  response.json({ item: { id: result.id, stockQuantity: result.stockQuantity } });
}));

adminRoutes.get("/tables", requireRole(Role.ADMIN, Role.STAFF, Role.MANAGER), asyncHandler(async (request, response) => {
  const restaurant = request.query.restaurantId ? await resolveRestaurant(String(request.query.restaurantId)) : null;
  if (request.query.restaurantId && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const { page, limit, skip } = pagination(request, 50, 200);
  const where = { ...(restaurant ? { restaurantId: restaurant.id } : {}), ...(request.query.includeInactive === "true" ? {} : { isActive: true }) };
  const [tables, total] = await Promise.all([prisma.restaurantTable.findMany({ where, orderBy: [{ restaurant: { name: "asc" } }, { label: "asc" }], skip, take: limit, include: { restaurant: { select: { slug: true, name: true } } } }), prisma.restaurantTable.count({ where })]);
  response.json({ tables: tables.map((table) => ({ id: table.id, restaurantId: table.restaurant?.slug, restaurantName: table.restaurant?.name, label: table.label, capacity: table.capacity, status: table.status, isActive: table.isActive })), pagination: pageMeta(page, limit, total) });
}));

adminRoutes.post("/tables", requireRole(Role.ADMIN, Role.STAFF, Role.MANAGER), validateBody(tableSchema), asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.body.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const table = await prisma.restaurantTable.create({ data: { restaurantId: restaurant.id, label: `${restaurant.slug}-${request.body.label}`, capacity: request.body.capacity } });
  response.status(201).json({ table: { id: table.id, restaurantId: restaurant.slug, label: table.label, capacity: table.capacity, status: table.status } });
}));

adminRoutes.patch("/tables/:id", requireRole(Role.ADMIN, Role.STAFF, Role.MANAGER), validateBody(z.object({ label: z.string().trim().min(1).max(30).optional(), capacity: z.coerce.number().int().min(1).max(30).optional(), isActive: z.boolean().optional() }).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (request, response) => {
  const table = await prisma.restaurantTable.update({ where: { id: request.params.id }, data: request.body });
  response.json({ table: { id: table.id, label: table.label, capacity: table.capacity, status: table.status, isActive: table.isActive } });
}));

adminRoutes.delete("/tables/:id", requireRole(Role.ADMIN, Role.STAFF, Role.MANAGER), asyncHandler(async (request, response) => {
  await prisma.restaurantTable.update({ where: { id: request.params.id }, data: { isActive: false } });
  response.json({ ok: true });
}));

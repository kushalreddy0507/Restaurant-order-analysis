import { Router } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";

export const categoryRoutes = Router();
const categorySchema = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(240).nullable().optional() });

categoryRoutes.use(authenticate);
categoryRoutes.get("/", asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 100, 250);
  const [categories, total] = await prisma.$transaction([
    prisma.category.findMany({ orderBy: { name: "asc" }, skip, take: limit, include: { _count: { select: { items: true } } } }),
    prisma.category.count(),
  ]);
  response.json({ categories: categories.map(({ _count, ...category }) => ({ ...category, itemCount: _count.items })), pagination: pageMeta(page, limit, total) });
}));

categoryRoutes.post("/", requireRole(Role.ADMIN, Role.MANAGER), validateBody(categorySchema), asyncHandler(async (request, response) => {
  const category = await prisma.category.create({ data: request.body });
  response.status(201).json({ category });
}));

categoryRoutes.patch("/:id", requireRole(Role.ADMIN, Role.MANAGER), validateBody(categorySchema.partial().refine((value) => Object.keys(value).length > 0)), asyncHandler(async (request, response) => {
  const category = await prisma.category.update({ where: { id: request.params.id }, data: request.body });
  response.json({ category });
}));

categoryRoutes.delete("/:id", requireRole(Role.ADMIN), asyncHandler(async (request, response) => {
  const itemCount = await prisma.menuItem.count({ where: { categoryId: request.params.id } });
  if (itemCount) throw new HttpError(409, "CATEGORY_IN_USE", "A category with menu items cannot be deleted. Reassign its items first.");
  await prisma.category.delete({ where: { id: request.params.id } });
  response.json({ ok: true });
}));

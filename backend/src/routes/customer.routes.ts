import { Router } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";

export const customerRoutes = Router();
const customerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(24).nullable().optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
});

customerRoutes.use(authenticate, requireRole(Role.ADMIN, Role.MANAGER));
customerRoutes.get("/", asyncHandler(async (request, response) => {
  const search = String(request.query.search ?? "").trim();
  const where = search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { email: { contains: search, mode: "insensitive" as const } }, { phone: { contains: search } }] } : {};
  const { page, limit, skip } = pagination(request, 50, 200);
  const [customers, total] = await prisma.$transaction([
    prisma.customer.findMany({ where, orderBy: { name: "asc" }, skip, take: limit, include: { _count: { select: { orders: true } } } }),
    prisma.customer.count({ where }),
  ]);
  response.json({ customers: customers.map(({ _count, ...customer }) => ({ ...customer, orderCount: _count.orders })), pagination: pageMeta(page, limit, total) });
}));

customerRoutes.post("/", validateBody(customerSchema), asyncHandler(async (request, response) => {
  const customer = await prisma.customer.create({ data: request.body });
  response.status(201).json({ customer });
}));

customerRoutes.patch("/:id", validateBody(customerSchema.partial().refine((value) => Object.keys(value).length > 0)), asyncHandler(async (request, response) => {
  const customer = await prisma.customer.update({ where: { id: request.params.id }, data: request.body });
  response.json({ customer });
}));

customerRoutes.delete("/:id", requireRole(Role.ADMIN), asyncHandler(async (request, response) => {
  const orderCount = await prisma.order.count({ where: { customerId: request.params.id } });
  if (orderCount) throw new HttpError(409, "CUSTOMER_HAS_ORDERS", "A customer with order history cannot be deleted.");
  await prisma.customer.delete({ where: { id: request.params.id } });
  response.json({ ok: true });
}));

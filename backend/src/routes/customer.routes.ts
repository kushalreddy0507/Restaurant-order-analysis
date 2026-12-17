import { Router } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";

export const customerRoutes = Router();
export const customerProfileRoutes = Router();
const customerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(24).nullable().optional(),
  email: z.string().trim().email().max(160).nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
});

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().refine((value) => {
  if (!value) return true;
  const date = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Use a valid calendar date.");
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  dietaryPreferences: z.array(z.string().trim().min(2).max(40)).max(12).optional(),
  allergens: z.array(z.string().trim().min(2).max(40)).max(20).optional(),
  preferredRestaurant: z.string().trim().max(60).nullable().optional(),
  preferredSeating: z.string().trim().max(80).nullable().optional(),
  birthday: dateField,
  anniversary: dateField,
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one profile field.");

async function ensureCustomerProfile(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } });
  if (!user) throw new HttpError(404, "PROFILE_NOT_FOUND", "Customer profile not found.");
  let customer = await prisma.customer.findUnique({ where: { userId }, select: { id: true, userId: true, name: true, phone: true, dietaryPreferences: true, allergens: true, preferredRestaurant: true, preferredSeating: true, birthday: true, anniversary: true } });
  if (!customer) {
    const byEmail = await prisma.customer.findUnique({ where: { email: user.email }, select: { id: true, userId: true } });
    customer = byEmail?.userId
      ? await prisma.customer.create({ data: { userId, name: user.name }, select: { id: true, userId: true, name: true, phone: true, dietaryPreferences: true, allergens: true, preferredRestaurant: true, preferredSeating: true, birthday: true, anniversary: true } })
      : byEmail
        ? await prisma.customer.update({ where: { id: byEmail.id }, data: { userId, name: user.name }, select: { id: true, userId: true, name: true, phone: true, dietaryPreferences: true, allergens: true, preferredRestaurant: true, preferredSeating: true, birthday: true, anniversary: true } })
        : await prisma.customer.create({ data: { userId, name: user.name, email: user.email }, select: { id: true, userId: true, name: true, phone: true, dietaryPreferences: true, allergens: true, preferredRestaurant: true, preferredSeating: true, birthday: true, anniversary: true } });
  }
  return { user, customer };
}

customerProfileRoutes.use(authenticate, requireRole(Role.CUSTOMER));
customerProfileRoutes.get("/me/profile", asyncHandler(async (request, response) => {
  const { user, customer } = await ensureCustomerProfile(request.auth!.userId);
  response.json({ profile: { id: customer.id, name: customer.name || user.name, email: user.email, phone: customer.phone, dietaryPreferences: customer.dietaryPreferences, allergens: customer.allergens, preferredRestaurant: customer.preferredRestaurant, preferredSeating: customer.preferredSeating, birthday: customer.birthday?.toISOString().slice(0, 10) ?? null, anniversary: customer.anniversary?.toISOString().slice(0, 10) ?? null } });
}));

customerProfileRoutes.patch("/me/profile", validateBody(profileSchema), asyncHandler(async (request, response) => {
  const { user, customer } = await ensureCustomerProfile(request.auth!.userId);
  const input = request.body as z.infer<typeof profileSchema>;
  const saved = await prisma.$transaction(async (tx) => {
    if (input.name !== undefined) await tx.user.update({ where: { id: user.id }, data: { name: input.name } });
    const data = { ...input, ...(input.name === undefined ? {} : { name: input.name }), ...(input.birthday === undefined ? {} : { birthday: input.birthday ? new Date(`${input.birthday}T12:00:00.000Z`) : null }), ...(input.anniversary === undefined ? {} : { anniversary: input.anniversary ? new Date(`${input.anniversary}T12:00:00.000Z`) : null }) };
    return tx.customer.update({ where: { id: customer.id }, data, select: { id: true, name: true, phone: true, dietaryPreferences: true, allergens: true, preferredRestaurant: true, preferredSeating: true, birthday: true, anniversary: true } });
  });
  response.json({ profile: { ...saved, email: user.email, birthday: saved.birthday?.toISOString().slice(0, 10) ?? null, anniversary: saved.anniversary?.toISOString().slice(0, 10) ?? null } });
}));

customerRoutes.use(authenticate, requireRole(Role.ADMIN, Role.MANAGER));
customerRoutes.get("/", asyncHandler(async (request, response) => {
  const search = String(request.query.search ?? "").trim();
  const where = search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { email: { contains: search, mode: "insensitive" as const } }, { phone: { contains: search } }] } : {};
  const { page, limit, skip } = pagination(request, 50, 200);
  const [customers, total] = await Promise.all([
    prisma.customer.findMany({ where, orderBy: { name: "asc" }, skip, take: limit, select: { id: true, userId: true, name: true, email: true, phone: true, createdAt: true, _count: { select: { orders: true } } } }),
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

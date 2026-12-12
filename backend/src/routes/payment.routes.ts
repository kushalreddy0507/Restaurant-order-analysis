import { Router } from "express";
import { PaymentStatus, Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { invalidateAnalyticsCaches } from "../lib/analytics-cache";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "./restaurant.routes";

export const paymentRoutes = Router();
const createSchema = z.object({ orderId: z.string().uuid(), amount: z.coerce.number().positive().max(1_000_000), method: z.enum(["CASH", "CARD", "UPI"]), status: z.enum(["PENDING", "PAID", "FAILED"]).default("PENDING") });
const statusSchema = z.object({ status: z.nativeEnum(PaymentStatus) });

paymentRoutes.use(authenticate);
paymentRoutes.get("/", asyncHandler(async (request, response) => {
  const orderId = request.query.orderId ? String(request.query.orderId) : undefined;
  const restaurantKey = typeof request.query.restaurantId === "string" && request.query.restaurantId ? request.query.restaurantId : undefined;
  const restaurant = restaurantKey ? await resolveRestaurant(restaurantKey) : null;
  if (restaurantKey && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const where: Prisma.PaymentWhereInput = {
    ...(orderId ? { orderId } : {}),
    order: {
      ...(restaurant ? { restaurantId: restaurant.id } : {}),
      ...(request.auth!.role === Role.CUSTOMER ? { userId: request.auth!.userId } : {}),
    },
  };
  const { page, limit, skip } = pagination(request, 50, 200);
  const payments = await prisma.payment.findMany({ where, orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip, take: limit, include: { order: { select: { orderNumber: true, restaurant: { select: { id: true, name: true, slug: true } }, customerId: true, userId: true, totalAmount: true } } } });
  const total = skip > 0 || payments.length === limit ? await prisma.payment.count({ where }) : payments.length;
  response.json({ payments: payments.map((payment) => ({ ...payment, amount: Number(payment.amount), order: { ...payment.order, totalAmount: Number(payment.order.totalAmount) } })), pagination: pageMeta(page, limit, total) });
}));

async function verifySettlement(tx: Prisma.TransactionClient, order: { id: string; status: string; totalAmount: Prisma.Decimal }, amount: Prisma.Decimal, paymentId?: string) {
  if (order.status === "CANCELLED") throw new HttpError(409, "ORDER_CANCELLED", "A cancelled order cannot receive a settled payment.");
  const paid = await tx.payment.aggregate({ where: { orderId: order.id, status: PaymentStatus.PAID, ...(paymentId ? { id: { not: paymentId } } : {}) }, _sum: { amount: true } });
  if (amount.plus(paid._sum.amount ?? 0).greaterThan(order.totalAmount)) throw new HttpError(409, "PAYMENT_OVERPAID", "Confirmed payments cannot exceed the order total.");
}

paymentRoutes.post("/", validateBody(createSchema), asyncHandler(async (request, response) => {
  const { orderId, amount: submittedAmount, method, status } = request.body as z.infer<typeof createSchema>;
  const amount = new Prisma.Decimal(submittedAmount);
  if (amount.decimalPlaces() > 2) throw new HttpError(400, "PAYMENT_AMOUNT_INVALID", "Use a payment amount with at most two decimal places.");
  const actor = request.auth!;
  const payment = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, userId: true, totalAmount: true } });
    if (!order || (actor.role === Role.CUSTOMER && order.userId !== actor.userId)) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (actor.role === Role.CUSTOMER && status !== "PENDING") throw new HttpError(403, "PAYMENT_STATUS_FORBIDDEN", "Customers can create a pending payment; staff confirms settlement.");
    if (amount.greaterThan(order.totalAmount)) throw new HttpError(400, "PAYMENT_AMOUNT_INVALID", "Payment amount cannot exceed the order total.");
    if (status === PaymentStatus.PAID) await verifySettlement(tx, order, amount);
    return tx.payment.create({ data: { orderId: order.id, amount, method, status } });
  });
  invalidateAnalyticsCaches();
  response.status(201).json({ payment: { ...payment, amount: Number(payment.amount) } });
}));

paymentRoutes.patch("/:id/status", requireRole(Role.ADMIN, Role.MANAGER, Role.STAFF), validateBody(statusSchema), asyncHandler(async (request, response) => {
  const { status } = request.body as z.infer<typeof statusSchema>;
  const payment = await prisma.$transaction(async (tx) => {
    const existing = await tx.payment.findUnique({ where: { id: request.params.id }, include: { order: { select: { id: true, status: true, totalAmount: true } } } });
    if (!existing) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    if (existing.status === status) return existing;
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${existing.order.id}::uuid FOR UPDATE`;
    if (status === PaymentStatus.PAID) await verifySettlement(tx, existing.order, existing.amount, existing.id);
    return tx.payment.update({ where: { id: existing.id }, data: { status, ...(status === PaymentStatus.PAID ? { paymentDate: new Date() } : {}) } });
  });
  invalidateAnalyticsCaches();
  response.json({ payment: { ...payment, amount: Number(payment.amount) } });
}));

paymentRoutes.delete("/:id", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  const result = await prisma.payment.deleteMany({ where: { id: request.params.id, status: { in: [PaymentStatus.PENDING, PaymentStatus.FAILED] } } });
  if (!result.count) {
    if (!await prisma.payment.findUnique({ where: { id: request.params.id }, select: { id: true } })) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    throw new HttpError(409, "PAYMENT_IMMUTABLE", "Settled payments are retained for audit; mark a payment as refunded instead.");
  }
  invalidateAnalyticsCaches();
  response.json({ ok: true });
}));

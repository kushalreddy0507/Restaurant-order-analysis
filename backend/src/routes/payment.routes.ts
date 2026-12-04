import { Router } from "express";
import { PaymentStatus, Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination, pageMeta } from "../lib/pagination";
import { prisma } from "../lib/prisma";

export const paymentRoutes = Router();
const createSchema = z.object({ orderId: z.string().uuid(), amount: z.coerce.number().positive().max(1_000_000), method: z.enum(["CASH", "CARD", "UPI"]), status: z.enum(["PENDING", "PAID", "FAILED"]).default("PENDING") });
const statusSchema = z.object({ status: z.nativeEnum(PaymentStatus) });

paymentRoutes.use(authenticate);
paymentRoutes.get("/", asyncHandler(async (request, response) => {
  const orderId = request.query.orderId ? String(request.query.orderId) : undefined;
  const where = { ...(orderId ? { orderId } : {}), ...(request.auth!.role === Role.CUSTOMER ? { order: { userId: request.auth!.userId } } : {}) };
  const { page, limit, skip } = pagination(request, 50, 200);
  const [payments, total] = await prisma.$transaction([
    prisma.payment.findMany({ where, orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }], skip, take: limit, include: { order: { select: { orderNumber: true, restaurant: { select: { id: true, name: true, slug: true } }, customerId: true, userId: true, totalAmount: true } } } }),
    prisma.payment.count({ where }),
  ]);
  response.json({ payments: payments.filter((payment) => request.auth!.role !== Role.CUSTOMER || payment.order.userId === request.auth!.userId).map((payment) => ({ ...payment, amount: Number(payment.amount), order: { ...payment.order, totalAmount: Number(payment.order.totalAmount) } })), pagination: pageMeta(page, limit, total) });
}));

paymentRoutes.post("/", validateBody(createSchema), asyncHandler(async (request, response) => {
  const order = await prisma.order.findUnique({ where: { id: request.body.orderId }, select: { id: true, userId: true, totalAmount: true } });
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (request.auth!.role === Role.CUSTOMER && order.userId !== request.auth!.userId) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (request.auth!.role === Role.CUSTOMER && request.body.status !== "PENDING") throw new HttpError(403, "PAYMENT_STATUS_FORBIDDEN", "Customers can create a pending payment; staff confirms settlement.");
  const amount = request.body.amount;
  if (amount > Number(order.totalAmount)) throw new HttpError(400, "PAYMENT_AMOUNT_INVALID", "Payment amount cannot exceed the order total.");
  if (request.body.status === PaymentStatus.PAID) {
    const paid = await prisma.payment.aggregate({ where: { orderId: order.id, status: PaymentStatus.PAID }, _sum: { amount: true } });
    if (Number(paid._sum.amount ?? 0) + amount > Number(order.totalAmount)) throw new HttpError(409, "PAYMENT_OVERPAID", "Confirmed payments cannot exceed the order total.");
  }
  const payment = await prisma.payment.create({ data: { orderId: order.id, amount, method: request.body.method, status: request.body.status } });
  response.status(201).json({ payment: { ...payment, amount: Number(payment.amount) } });
}));

paymentRoutes.patch("/:id/status", requireRole(Role.ADMIN, Role.MANAGER, Role.STAFF), validateBody(statusSchema), asyncHandler(async (request, response) => {
  const existing = await prisma.payment.findUnique({ where: { id: request.params.id }, include: { order: { select: { id: true, totalAmount: true } } } });
  if (!existing) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
  if (request.body.status === PaymentStatus.PAID) {
    const paid = await prisma.payment.aggregate({ where: { orderId: existing.orderId, status: PaymentStatus.PAID, id: { not: existing.id } }, _sum: { amount: true } });
    if (Number(paid._sum.amount ?? 0) + Number(existing.amount) > Number(existing.order.totalAmount)) throw new HttpError(409, "PAYMENT_OVERPAID", "Confirmed payments cannot exceed the order total.");
  }
  const payment = await prisma.payment.update({ where: { id: existing.id }, data: { status: request.body.status, ...(request.body.status === PaymentStatus.PAID ? { paymentDate: new Date() } : {}) } });
  response.json({ payment: { ...payment, amount: Number(payment.amount) } });
}));

paymentRoutes.delete("/:id", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  const payment = await prisma.payment.findUnique({ where: { id: request.params.id } });
  if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
  if (payment.status !== PaymentStatus.PENDING && payment.status !== PaymentStatus.FAILED) throw new HttpError(409, "PAYMENT_IMMUTABLE", "Settled payments are retained for audit; mark a payment as refunded instead.");
  await prisma.payment.delete({ where: { id: payment.id } });
  response.json({ ok: true });
}));

import { Router } from "express";
import { OrderStatus, RefundStatus, Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination } from "../lib/pagination";
import { changeOrderStatus, createOrder, getOrder, getRefunds, listOrders, onlineQueue, requestRefund, reviewRefund, updateOrderItems } from "../services/orders.service";

export const orderRoutes = Router();
export const refundRoutes = Router();

const orderSchema = z.object({
  restaurantId: z.string().min(1), mode: z.enum(["DINE_IN", "ONLINE"]), subtype: z.enum(["TAKEAWAY", "DELIVERY"]).optional(), paymentMethod: z.enum(["CASH", "CARD", "UPI"]).default("CASH"),
  customerId: z.string().uuid().optional(),
  giftCardCode: z.string().trim().min(8).max(40).optional(),
  tableId: z.string().uuid().optional(), reservationId: z.string().uuid().optional(), customerName: z.string().trim().max(80).optional(),
  items: z.array(z.object({ menuItemId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(100) })).min(1).max(100),
});
const statusSchema = z.object({ status: z.nativeEnum(OrderStatus) });
const lineQuantity = z.number().int().min(1).max(100);
const editItemsSchema = z.object({
  expectedItems: z.array(z.object({ id: z.string().uuid(), quantity: lineQuantity })).max(100),
  items: z.array(z.object({ id: z.string().uuid().optional(), menuItemId: z.string().uuid(), quantity: lineQuantity })).min(1).max(100),
});
const refundSchema = z.object({ reason: z.string().trim().min(3).max(500), items: z.array(z.object({ orderItemId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(100) })).min(1) });

orderRoutes.use(authenticate);
orderRoutes.post("/", validateBody(orderSchema), asyncHandler(async (request, response) => {
  const result = await createOrder({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.body);
  response.status(201).json({ order: result });
}));

orderRoutes.get("/me", asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 25, 100);
  const result = await listOrders({ userId: request.auth!.userId, role: Role.CUSTOMER, name: request.auth!.name }, { restaurantId: request.query.restaurantId ? String(request.query.restaurantId) : undefined, status: request.query.status && Object.values(OrderStatus).includes(String(request.query.status) as OrderStatus) ? String(request.query.status) as OrderStatus : undefined, type: String(request.query.type ?? ""), page, limit, skip });
  response.json(result);
}));

orderRoutes.get("/queue", asyncHandler(async (request, response) => {
  const restaurantId = String(request.query.restaurantId ?? "");
  if (!restaurantId) throw new HttpError(400, "RESTAURANT_REQUIRED", "Provide restaurantId.");
  response.json({ queue: await onlineQueue({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, restaurantId) });
}));

orderRoutes.get("/", asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 25, 100);
  const result = await listOrders({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, { restaurantId: request.query.restaurantId ? String(request.query.restaurantId) : undefined, status: request.query.status && Object.values(OrderStatus).includes(String(request.query.status) as OrderStatus) ? String(request.query.status) as OrderStatus : undefined, type: String(request.query.type ?? ""), page, limit, skip });
  response.json(result);
}));

orderRoutes.get("/:id", asyncHandler(async (request, response) => {
  response.json({ order: await getOrder({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id) });
}));

orderRoutes.delete("/:id", asyncHandler(async (request, response) => {
  const order = await changeOrderStatus({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, OrderStatus.CANCELLED);
  response.json({ order });
}));

orderRoutes.get("/:id/items", asyncHandler(async (request, response) => {
  const order = await getOrder({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id);
  response.json({ items: order.items });
}));

orderRoutes.patch("/:id/items", validateBody(editItemsSchema), asyncHandler(async (request, response) => {
  const order = await updateOrderItems({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, request.body);
  response.json({ order });
}));

orderRoutes.patch("/:id/status", validateBody(statusSchema), asyncHandler(async (request, response) => {
  const order = await changeOrderStatus({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, request.body.status);
  response.json({ order });
}));

orderRoutes.post("/:id/refund", requireRole(Role.CUSTOMER, Role.ADMIN), validateBody(refundSchema), asyncHandler(async (request, response) => {
  const refund = await requestRefund({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, request.body.reason, request.body.items);
  response.status(201).json({ refund: { id: refund.id, status: refund.status, amount: Number(refund.amount), reason: refund.reason, createdAt: refund.createdAt.toISOString() } });
}));

refundRoutes.use(authenticate);
refundRoutes.get("/", requireRole(Role.ADMIN), asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 25, 100);
  const status = request.query.status && Object.values(RefundStatus).includes(String(request.query.status) as RefundStatus) ? String(request.query.status) as RefundStatus : undefined;
  response.json(await getRefunds({ status, page, limit, skip }));
}));

refundRoutes.patch("/:id", requireRole(Role.ADMIN), validateBody(z.object({ status: z.enum(["APPROVED", "REJECTED"]) })), asyncHandler(async (request, response) => {
  const refund = await reviewRefund({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, request.body.status);
  response.json({ refund: { id: refund.id, orderNumber: refund.order.orderNumber, status: refund.status, amount: Number(refund.amount), reviewedAt: refund.reviewedAt?.toISOString() } });
}));

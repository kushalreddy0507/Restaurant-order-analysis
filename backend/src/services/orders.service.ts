import { OrderMode, OrderStatus, OrderSubType, OrderType, PaymentMethod, RefundStatus, Role, StockChangeType, Prisma } from "@prisma/client";
import { HttpError } from "../lib/errors";
import { canDeductStock, nextOrderStatus } from "../lib/domain";
import { prisma } from "../lib/prisma";
import { publishOrderEvent } from "../lib/events";
import { resolveRestaurant } from "../routes/restaurant.routes";

type Actor = { userId: string; role: Role; name: string };
type CreateOrderInput = {
  restaurantId: string;
  customerId?: string;
  mode: OrderMode;
  subtype?: OrderSubType;
  tableId?: string;
  reservationId?: string;
  customerName?: string;
  paymentMethod?: PaymentMethod;
  items: Array<{ menuItemId: string; quantity: number }>;
};

const ACTIVE_QUEUE_STATUSES: OrderStatus[] = ["PLACED", "PENDING", "PREPARING", "READY"];
const PENDING_START_STATUSES: OrderStatus[] = ["PLACED", "PENDING"];
const PAID_STATUSES: OrderStatus[] = ["SERVED", "DELIVERED", "COMPLETED"];

export function mapOrder(order: Prisma.OrderGetPayload<{ include: { table: true; restaurant: { select: { slug: true } }; items: { include: { menuItem: { include: { category: true } } } }; reservation: true } }>) {
  return {
    id: order.id,
    orderNumber: String(order.orderNumber),
    restaurantId: order.restaurant?.slug ?? order.restaurantId,
    type: order.mode === "DINE_IN" ? "DINE_IN" : order.subType ?? order.type,
    mode: order.mode,
    subtype: order.subType,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    customerName: order.customerName ?? "Guest",
    tableId: order.tableId ?? undefined,
    tableLabel: order.table?.label ?? undefined,
    reservationId: order.reservationId ?? undefined,
    bookingCode: order.reservation?.bookingCode,
    total: Number(order.totalAmount),
    items: order.items.map((item) => ({ id: item.id, menuItemId: item.menuItemId, name: item.menuItem.name, category: item.menuItem.category.name, quantity: item.quantity, refundedQuantity: item.refundedQuantity, unitPrice: Number(item.unitPrice), unitCost: Number(item.unitCost) })),
  };
}

async function queuePositions(restaurantIds: string[], orderIds: string[]) {
  const positions = new Map<string, number>();
  if (!restaurantIds.length || !orderIds.length) return positions;

  type QueuePositionRow = { id: string; position: bigint };
  const rows = await prisma.$queryRaw<QueuePositionRow[]>(Prisma.sql`
    WITH active_queue AS (
      SELECT "id",
        ROW_NUMBER() OVER (PARTITION BY "restaurantId" ORDER BY "createdAt" ASC, "orderNumber" ASC) AS position
      FROM "Order"
      WHERE "restaurantId" IN (${Prisma.join(restaurantIds.map((id) => Prisma.sql`${id}::uuid`))})
        AND "mode" = 'ONLINE'::"OrderMode"
        AND "status" IN (${Prisma.join(ACTIVE_QUEUE_STATUSES.map((status) => Prisma.sql`${status}::"OrderStatus"`))})
    )
    SELECT "id", position FROM active_queue
    WHERE "id" IN (${Prisma.join(orderIds.map((id) => Prisma.sql`${id}::uuid`))})
  `);
  for (const row of rows) positions.set(row.id, Number(row.position));
  return positions;
}

export async function createOrder(actor: Actor, input: CreateOrderInput) {
  if (!input.items.length) throw new HttpError(400, "ORDER_EMPTY", "Add at least one menu item.");
  if ((input.mode === "DINE_IN" && input.subtype) || (input.mode === "ONLINE" && !input.subtype)) throw new HttpError(400, "ORDER_TYPE_INVALID", "Choose dine-in or an online order type.");
  const restaurant = await resolveRestaurant(input.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");

  const merged = new Map<string, number>();
  for (const item of input.items) merged.set(item.menuItemId, (merged.get(item.menuItemId) ?? 0) + item.quantity);
  if ([...merged.values()].some((quantity) => quantity < 1 || quantity > 100)) throw new HttpError(400, "QUANTITY_INVALID", "Each menu item quantity must be between 1 and 100.");

  const order = await prisma.$transaction(async (tx) => {
    let tableId: string | null = null;
    let reservationId: string | null = null;
    if (input.mode === "DINE_IN") {
      if (!input.reservationId || !input.tableId) throw new HttpError(400, "RESERVATION_REQUIRED", "Dine-in orders must be linked to an active reservation and table.");
      const reservation = await tx.reservation.findUnique({ where: { id: input.reservationId }, include: { table: true } });
      if (!reservation || reservation.restaurantId !== restaurant.id || reservation.tableId !== input.tableId || !["RESERVED", "OCCUPIED"].includes(reservation.status)) throw new HttpError(409, "RESERVATION_INVALID", "Choose a valid reservation and table before ordering.");
      if (actor.role === Role.CUSTOMER && reservation.userId !== actor.userId) throw new HttpError(403, "FORBIDDEN", "This reservation does not belong to your account.");
      tableId = reservation.tableId;
      reservationId = reservation.id;
    }

    const menuItems = await tx.menuItem.findMany({ where: { id: { in: [...merged.keys()] }, restaurantId: restaurant.id, isActive: true, ...(restaurant.hasBar ? {} : { isAlcoholic: false }) } });
    if (menuItems.length !== merged.size) throw new HttpError(409, "MENU_ITEM_UNAVAILABLE", "One or more menu items are no longer available.");
    const byId = new Map(menuItems.map((item) => [item.id, item]));
    for (const [menuItemId, quantity] of merged) {
      const item = byId.get(menuItemId)!;
      if (!canDeductStock(item.stockQuantity, quantity)) throw new HttpError(409, "OUT_OF_STOCK", `${item.name} does not have enough stock.`);
      const changed = await tx.menuItem.updateMany({ where: { id: item.id, stockQuantity: { gte: quantity } }, data: { stockQuantity: { decrement: quantity } } });
      if (!changed.count) throw new HttpError(409, "OUT_OF_STOCK", `${item.name} sold out while the order was being placed.`);
    }

    const legacyType: OrderType = input.mode === "DINE_IN" ? "DINE_IN" : input.subtype === "DELIVERY" ? "DELIVERY" : "TAKEAWAY";
    const customer = actor.role === Role.CUSTOMER
      ? await tx.customer.upsert({
          where: { userId: actor.userId },
          create: { userId: actor.userId, name: input.customerName?.trim() || actor.name },
          update: { name: input.customerName?.trim() || actor.name },
        })
      : input.customerId
        ? await tx.customer.findUnique({ where: { id: input.customerId } })
        : await tx.customer.create({ data: { name: input.customerName?.trim() || "Walk-in guest" } });
    if (!customer) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found.");
    const customerName = input.customerName?.trim() || customer.name;
    const orderLines = [...merged].map(([menuItemId, quantity]) => {
      const item = byId.get(menuItemId)!;
      return { menuItemId, quantity, unitPrice: item.price, unitCost: item.cost };
    });
    const totalCents = orderLines.reduce((sum, item) => sum + Number(item.unitPrice) * 100 * item.quantity, 0);
    const totalAmount = new Prisma.Decimal((Math.round(totalCents) / 100).toFixed(2));
    const created = await tx.order.create({
      data: {
        restaurantId: restaurant.id,
        customerId: customer.id,
        userId: customer.userId,
        totalAmount,
        type: legacyType,
        mode: input.mode,
        subType: input.subtype,
        status: "PLACED",
        tableId,
        reservationId,
        customerName,
        items: { create: orderLines },
        payments: { create: { amount: totalAmount, method: input.paymentMethod ?? PaymentMethod.CASH, status: "PENDING" } },
      },
      include: { table: true, restaurant: { select: { slug: true } }, reservation: true, items: { include: { menuItem: { include: { category: true } } } } },
    });
    await tx.stockLog.createMany({ data: [...merged].map(([menuItemId, quantity]) => ({ menuItemId, orderId: created.id, kind: StockChangeType.SALE, delta: -quantity, reason: `Order #${created.orderNumber}` })) });
    return created;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  let queuePosition: number | undefined;
  if (order.mode === "ONLINE") {
    try {
      queuePosition = await prisma.order.count({ where: { restaurantId: order.restaurantId, mode: "ONLINE", status: { in: ACTIVE_QUEUE_STATUSES }, OR: [{ createdAt: { lt: order.createdAt } }, { createdAt: order.createdAt, orderNumber: { lte: order.orderNumber } }] } });
    } catch (error) {
      console.error("Order was committed, but queue position could not be calculated.", { orderId: order.id }, error);
    }
  }
  try {
    publishOrderEvent({ restaurantId: restaurant.slug, orderId: order.id, userId: actor.userId, status: order.status, queuePosition });
  } catch (error) {
    console.error("Order was committed, but its live update could not be published.", { orderId: order.id }, error);
  }
  return { ...mapOrder(order), restaurantId: restaurant.slug, queuePosition, estimatedMinutes: queuePosition ? queuePosition * 15 : undefined };
}

export async function listOrders(actor: Actor, options: { restaurantId?: string; status?: OrderStatus; type?: string; page: number; limit: number; skip: number }) {
  const restaurant = options.restaurantId ? await resolveRestaurant(options.restaurantId) : null;
  if (options.restaurantId && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const where: Prisma.OrderWhereInput = {
    ...(actor.role === Role.CUSTOMER ? { userId: actor.userId } : {}),
    ...(restaurant ? { restaurantId: restaurant.id } : {}),
    ...(options.status ? { status: options.status } : {}),
    ...(options.type === "DINE_IN" ? { mode: "DINE_IN" } : options.type === "ONLINE" ? { mode: "ONLINE" } : options.type === "TAKEAWAY" || options.type === "DELIVERY" ? { subType: options.type } : {}),
  };
  const [rows, total] = await prisma.$transaction([
      prisma.order.findMany({ where, orderBy: [{ createdAt: "desc" }, { orderNumber: "desc" }], skip: options.skip, take: options.limit, include: { table: true, restaurant: { select: { slug: true } }, reservation: true, items: { include: { menuItem: { include: { category: true } } } } } }),
    prisma.order.count({ where }),
  ]);
  const activeOnline = rows.filter((row) => row.restaurantId && row.mode === "ONLINE" && ACTIVE_QUEUE_STATUSES.includes(row.status));
  const positions = await queuePositions(activeOnline.map((row) => row.restaurantId!), activeOnline.map((row) => row.id));
  const formatted = rows.map((row) => ({ ...mapOrder(row), queuePosition: positions.get(row.id), estimatedMinutes: positions.get(row.id) ? positions.get(row.id)! * 15 : undefined }));
  return { orders: formatted, pagination: { page: options.page, limit: options.limit, total, pages: Math.ceil(total / options.limit) } };
}

export async function getOrder(actor: Actor, orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { table: true, restaurant: { select: { slug: true } }, reservation: true, items: { include: { menuItem: { include: { category: true } } } } } });
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (actor.role === Role.CUSTOMER && order.userId !== actor.userId) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  const position = order.mode === "ONLINE" && ACTIVE_QUEUE_STATUSES.includes(order.status) ? await prisma.order.count({ where: { restaurantId: order.restaurantId, mode: "ONLINE", status: { in: ACTIVE_QUEUE_STATUSES }, OR: [{ createdAt: { lt: order.createdAt } }, { createdAt: order.createdAt, orderNumber: { lt: order.orderNumber } }] } }) + 1 : undefined;
  return { ...mapOrder(order), queuePosition: position, estimatedMinutes: position ? position * 15 : undefined };
}

export async function changeOrderStatus(actor: Actor, orderId: string, requested: OrderStatus) {
  const existing = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!existing) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (requested === "CANCELLED") {
    if (actor.role === Role.CUSTOMER && (existing.userId !== actor.userId || !["PLACED", "PENDING"].includes(existing.status))) throw new HttpError(403, "CANCEL_NOT_ALLOWED", "You can cancel your order before the kitchen starts preparing it.");
    await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({ where: { id: existing.id, status: { in: ["PLACED", "PENDING", "PREPARING", "READY"] } }, data: { status: "CANCELLED" } });
      if (!changed.count) throw new HttpError(409, "ORDER_ALREADY_FINISHED", "This order can no longer be cancelled.");
      for (const item of existing.items) {
        const restock = item.quantity - item.refundedQuantity;
        if (restock <= 0) continue;
        await tx.menuItem.update({ where: { id: item.menuItemId }, data: { stockQuantity: { increment: restock } } });
        await tx.stockLog.create({ data: { menuItemId: item.menuItemId, orderId: existing.id, kind: StockChangeType.ADJUSTMENT, delta: restock, reason: `Cancelled order #${existing.orderNumber}` } });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } else {
    if (![Role.ADMIN, Role.MANAGER, Role.STAFF].some((role) => role === actor.role)) throw new HttpError(403, "FORBIDDEN", "Only staff can update an order's progress.");
    const next = nextOrderStatus(existing.status, existing.mode === "DINE_IN");
    if (next !== requested) throw new HttpError(409, "STATUS_TRANSITION_INVALID", `Order status cannot move from ${existing.status} to ${requested}.`);
    await prisma.$transaction(async (tx) => {
      if (existing.mode === "ONLINE" && existing.status === "PLACED" && existing.restaurantId) {
        await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${existing.restaurantId}::uuid FOR UPDATE`;
        const current = await tx.order.findUnique({ where: { id: existing.id }, select: { status: true } });
        if (!current || current.status !== "PLACED") throw new HttpError(409, "ORDER_CHANGED", "This order has already changed. Refresh the queue.");
        const oldest = await tx.order.findFirst({ where: { restaurantId: existing.restaurantId, mode: "ONLINE", status: { in: PENDING_START_STATUSES } }, orderBy: [{ createdAt: "asc" }, { orderNumber: "asc" }], select: { id: true } });
        if (oldest?.id !== existing.id) throw new HttpError(409, "FIFO_ORDER_REQUIRED", "Start the oldest pending online order first.");
      }
      const changed = await tx.order.updateMany({ where: { id: existing.id, status: existing.status }, data: { status: requested, ...(requested === "SERVED" || requested === "DELIVERED" ? { completedAt: new Date() } : {}) } });
      if (!changed.count) throw new HttpError(409, "ORDER_CHANGED", "This order has already changed. Refresh the order list.");
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  const order = await getOrder(actor.role === Role.CUSTOMER ? actor : { ...actor, role: Role.ADMIN }, existing.id);
  if (order.restaurantId) publishOrderEvent({ restaurantId: order.restaurantId, orderId: existing.id, userId: existing.userId ?? actor.userId, status: requested });
  return order;
}

export async function requestRefund(actor: Actor, orderId: string, reason: string, lines: Array<{ orderItemId: string; quantity: number }>) {
  const quantities = new Map<string, number>();
  for (const line of lines) quantities.set(line.orderItemId, (quantities.get(line.orderItemId) ?? 0) + line.quantity);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (order.userId !== actor.userId && actor.role === Role.CUSTOMER) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (!["SERVED", "DELIVERED", "COMPLETED"].includes(order.status)) throw new HttpError(409, "REFUND_NOT_AVAILABLE", "Refunds can be requested after an order is served or delivered.");
    const byId = new Map(order.items.map((item) => [item.id, item]));
    let amount = 0;
    for (const [id, quantity] of quantities) {
      const item = byId.get(id);
      if (!item) throw new HttpError(400, "REFUND_ITEM_INVALID", "A refund item does not belong to this order.");
      const pending = await tx.refundItem.aggregate({ where: { orderItemId: id, refund: { status: "REQUESTED" } }, _sum: { quantity: true } });
      const remaining = item.quantity - item.refundedQuantity - (pending._sum.quantity ?? 0);
      if (quantity < 1 || quantity > remaining) throw new HttpError(409, "REFUND_QUANTITY_INVALID", "The requested quantity exceeds refundable units.");
      amount += Number(item.unitPrice) * quantity;
    }
    return tx.refund.create({ data: { orderId, requestedById: actor.userId, reason: reason.trim(), amount, status: RefundStatus.REQUESTED, items: { create: [...quantities].map(([orderItemId, quantity]) => ({ orderItemId, quantity, amount: Number(byId.get(orderItemId)!.unitPrice) * quantity })) } }, include: { items: true } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function reviewRefund(actor: Actor, refundId: string, status: "APPROVED" | "REJECTED") {
  return prisma.$transaction(async (tx) => {
    const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { order: true, items: { include: { orderItem: true } } } });
    if (!refund) throw new HttpError(404, "REFUND_NOT_FOUND", "Refund request not found.");
    if (refund.status !== "REQUESTED") throw new HttpError(409, "REFUND_ALREADY_REVIEWED", "This refund request has already been reviewed.");
    if (status === "APPROVED") {
      for (const line of refund.items) {
        const updated = await tx.orderItem.updateMany({ where: { id: line.orderItemId, refundedQuantity: { lte: line.orderItem.quantity - line.quantity } }, data: { refundedQuantity: { increment: line.quantity } } });
        if (!updated.count) throw new HttpError(409, "REFUND_QUANTITY_INVALID", "These units have already been refunded.");
        await tx.menuItem.update({ where: { id: line.orderItem.menuItemId }, data: { stockQuantity: { increment: line.quantity } } });
        await tx.stockLog.create({ data: { menuItemId: line.orderItem.menuItemId, orderId: refund.orderId, refundId, kind: StockChangeType.REFUND_RESTOCK, delta: line.quantity, reason: `Approved refund for order #${refund.order.orderNumber}` } });
      }
    }
    return tx.refund.update({ where: { id: refundId }, data: { status, reviewedById: actor.userId, reviewedAt: new Date() }, include: { items: true, order: { select: { orderNumber: true } } } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function onlineQueue(actor: Actor, restaurantKey: string) {
  const restaurant = await resolveRestaurant(restaurantKey);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const where: Prisma.OrderWhereInput = { restaurantId: restaurant.id, mode: "ONLINE", status: { in: ACTIVE_QUEUE_STATUSES }, ...(actor.role === Role.CUSTOMER ? { userId: actor.userId } : {}) };
  const rows = await prisma.order.findMany({ where, orderBy: [{ createdAt: "asc" }, { orderNumber: "asc" }], include: { table: true, restaurant: { select: { slug: true } }, reservation: true, items: { include: { menuItem: { include: { category: true } } } } } });
  const positions = actor.role === Role.CUSTOMER ? await queuePositions([restaurant.id], rows.map((row) => row.id)) : new Map<string, number>();
  const queue: Array<ReturnType<typeof mapOrder> & { queuePosition: number; estimatedMinutes: number }> = [];
  for (const [index, row] of rows.entries()) {
    const position = actor.role === Role.CUSTOMER ? positions.get(row.id) ?? index + 1 : index + 1;
    queue.push({ ...mapOrder(row), restaurantId: restaurant.slug, queuePosition: position, estimatedMinutes: position * 15 });
  }
  return queue;
}

export async function getRefunds(options: { status?: RefundStatus; page: number; limit: number; skip: number }) {
  const where = options.status ? { status: options.status } : {};
  const [refunds, total] = await prisma.$transaction([
    prisma.refund.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: options.skip,
      take: options.limit,
      include: {
        order: { select: { orderNumber: true, restaurant: { select: { slug: true, name: true } } } },
        requestedBy: { select: { name: true, email: true } },
        items: { include: { orderItem: { include: { menuItem: { select: { name: true } } } } } },
      },
    }),
    prisma.refund.count({ where }),
  ]);
  return { refunds: refunds.map((refund) => ({ id: refund.id, orderNumber: refund.order.orderNumber, restaurant: refund.order.restaurant, requestedBy: refund.requestedBy, reason: refund.reason, status: refund.status, amount: Number(refund.amount), createdAt: refund.createdAt.toISOString(), items: refund.items.map((line) => ({ name: line.orderItem.menuItem.name, quantity: line.quantity, amount: Number(line.amount) })) })), pagination: { page: options.page, limit: options.limit, total, pages: Math.ceil(total / options.limit) } };
}

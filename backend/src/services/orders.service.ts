import { randomUUID } from "node:crypto";
import { OrderMode, OrderStatus, OrderSubType, OrderType, PaymentMethod, RefundStatus, Role, StockChangeType, Prisma } from "@prisma/client";
import { HttpError } from "../lib/errors";
import { invalidateAnalyticsCaches } from "../lib/analytics-cache";
import { canDeductStock, nextOrderStatus } from "../lib/domain";
import { prisma } from "../lib/prisma";
import { publishOrderEvent } from "../lib/events";
import { hashGiftCode } from "./gift-card.service";
import { awardOrderPoints } from "./loyalty.service";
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
  giftCardCode?: string;
  items: Array<{ menuItemId: string; quantity: number }>;
};
type EditOrderItems = {
  expectedItems: Array<{ id: string; quantity: number }>;
  items: Array<{ id?: string; menuItemId: string; quantity: number }>;
};

const orderSelect = {
  id: true,
  orderNumber: true,
  restaurantId: true,
  userId: true,
  type: true,
  mode: true,
  subType: true,
  status: true,
  createdAt: true,
  customerName: true,
  tableId: true,
  reservationId: true,
  totalAmount: true,
  table: { select: { label: true } },
  restaurant: { select: { slug: true } },
  reservation: { select: { bookingCode: true } },
  items: {
    select: {
      id: true,
      menuItemId: true,
      quantity: true,
      refundedQuantity: true,
      unitPrice: true,
      unitCost: true,
      menuItem: { select: { name: true, category: { select: { name: true } } } },
    },
  },
} satisfies Prisma.OrderSelect;

const TX_OPTIONS = { timeout: 15_000, maxWait: 10_000 };
const ACTIVE_QUEUE_STATUSES: OrderStatus[] = ["PLACED", "PENDING", "PREPARING", "READY"];
const PENDING_START_STATUSES: OrderStatus[] = ["PLACED", "PENDING"];

const customerCache = new Map<string, { id: string; name: string; userId: string }>();

function cacheCustomer(customer: { id: string; name: string; userId: string | null }) {
  if (!customer.userId) return;
  customerCache.set(customer.userId, { id: customer.id, name: customer.name, userId: customer.userId });
  if (customerCache.size > 500) customerCache.delete(customerCache.keys().next().value!);
}

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

export function mapOrder(order: OrderRow) {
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
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.menuItem.name,
      category: item.menuItem.category.name,
      quantity: item.quantity,
      refundedQuantity: item.refundedQuantity,
      unitPrice: Number(item.unitPrice),
      unitCost: Number(item.unitCost),
    })),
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

async function resolveOrderCustomer(actor: Actor, input: CreateOrderInput): Promise<{ id: string; name: string; userId: string | null }> {
  if (actor.role === Role.CUSTOMER) {
    const desiredName = input.customerName?.trim() || actor.name;
    const cached = customerCache.get(actor.userId);
    if (cached && cached.name === desiredName) return cached;

    const rows = await prisma.$queryRaw<Array<{ id: string; name: string; userId: string }>>`
      INSERT INTO "Customer" ("id", "userId", "name")
      VALUES (${randomUUID()}::uuid, ${actor.userId}::uuid, ${desiredName})
      ON CONFLICT ("userId") DO UPDATE
      SET "name" = EXCLUDED."name"
      RETURNING "id", "name", "userId"
    `;
    const customer = rows[0];
    cacheCustomer(customer);
    return customer;
  }

  if (input.customerId) {
    const found = await prisma.customer.findUnique({ where: { id: input.customerId }, select: { id: true, name: true, userId: true } });
    if (!found) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found.");
    return found;
  }

  return prisma.customer.create({
    data: { name: input.customerName?.trim() || "Walk-in guest" },
    select: { id: true, name: true, userId: true },
  });
}

export async function createOrder(actor: Actor, input: CreateOrderInput) {
  if (!input.items.length) throw new HttpError(400, "ORDER_EMPTY", "Add at least one menu item.");
  if ((input.mode === "DINE_IN" && input.subtype) || (input.mode === "ONLINE" && !input.subtype)) throw new HttpError(400, "ORDER_TYPE_INVALID", "Choose dine-in or an online order type.");
  if (input.mode === "DINE_IN" && (!input.reservationId || !input.tableId)) {
    throw new HttpError(400, "RESERVATION_REQUIRED", "Dine-in orders must be linked to an active reservation and table.");
  }

  const restaurant = await resolveRestaurant(input.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");

  const merged = new Map<string, number>();
  for (const item of input.items) merged.set(item.menuItemId, (merged.get(item.menuItemId) ?? 0) + item.quantity);
  if ([...merged.values()].some((quantity) => quantity < 1 || quantity > 100)) throw new HttpError(400, "QUANTITY_INVALID", "Each menu item quantity must be between 1 and 100.");

  const sortedEntries = [...merged.entries()].sort(([left], [right]) => left.localeCompare(right));
  const itemIds = sortedEntries.map(([id]) => id);
  const itemQtys = sortedEntries.map(([, qty]) => qty);

  // Resolve customer before opening the transaction so we keep the interactive tx minimal.
  const customer = await resolveOrderCustomer(actor, input);
  const customerName = input.customerName?.trim() || customer.name;
  const legacyType: OrderType = input.mode === "DINE_IN" ? "DINE_IN" : input.subtype === "DELIVERY" ? "DELIVERY" : "TAKEAWAY";

  const committed = await prisma.$transaction(async (tx) => {
    let tableId: string | null = null;
    let tableLabel: string | undefined;
    let reservationId: string | null = null;
    let bookingCode: string | undefined;

    if (input.mode === "DINE_IN") {
      const reservation = await tx.reservation.findUnique({
        where: { id: input.reservationId! },
        select: { id: true, restaurantId: true, tableId: true, userId: true, status: true, bookingCode: true, table: { select: { label: true } } },
      });
      if (!reservation || reservation.restaurantId !== restaurant.id || reservation.tableId !== input.tableId || !["RESERVED", "OCCUPIED"].includes(reservation.status)) {
        throw new HttpError(409, "RESERVATION_INVALID", "Choose a valid reservation and table before ordering.");
      }
      if (actor.role === Role.CUSTOMER && reservation.userId !== actor.userId) {
        throw new HttpError(403, "FORBIDDEN", "This reservation does not belong to your account.");
      }
      tableId = reservation.tableId;
      tableLabel = reservation.table.label;
      reservationId = reservation.id;
      bookingCode = reservation.bookingCode;
    }

    // Batch-validate and atomically deduct stock for every cart item in a single round-trip.
    const updatedItems = await tx.$queryRaw<Array<{ id: string; name: string; price: Prisma.Decimal; cost: Prisma.Decimal; category: string }>>(Prisma.sql`
      UPDATE "MenuItem" AS mi
      SET "stockQuantity" = mi."stockQuantity" - req.qty,
          "updatedAt" = NOW()
      FROM UNNEST(${itemIds}::uuid[], ${itemQtys}::int[]) AS req(id, qty),
           "Category" AS c
      WHERE mi."id" = req.id
        AND c."id" = mi."categoryId"
        AND mi."restaurantId" = ${restaurant.id}::uuid
        AND mi."isActive" = true
        ${restaurant.hasBar ? Prisma.empty : Prisma.sql`AND mi."isAlcoholic" = false`}
        AND mi."stockQuantity" >= req.qty
      RETURNING mi."id", mi."name", mi."price", mi."cost", c."name" AS "category"
    `);

    if (updatedItems.length !== sortedEntries.length) {
      const existing = await tx.menuItem.findMany({
        where: { id: { in: itemIds }, restaurantId: restaurant.id, isActive: true, ...(restaurant.hasBar ? {} : { isAlcoholic: false }) },
        select: { id: true, name: true, stockQuantity: true },
      });
      if (existing.length !== sortedEntries.length) {
        throw new HttpError(409, "MENU_ITEM_UNAVAILABLE", "One or more menu items are no longer available.");
      }
      const byExistingId = new Map(existing.map((item) => [item.id, item]));
      for (const [menuItemId, quantity] of sortedEntries) {
        const found = byExistingId.get(menuItemId)!;
        if (!canDeductStock(found.stockQuantity, quantity)) {
          throw new HttpError(409, "OUT_OF_STOCK", `${found.name} does not have enough stock.`);
        }
      }
      throw new HttpError(409, "OUT_OF_STOCK", "One or more menu items sold out while placing your order.");
    }

    const byId = new Map(updatedItems.map((item) => [item.id, item]));
    const orderLines = sortedEntries.map(([menuItemId, quantity]) => {
      const item = byId.get(menuItemId)!;
      return { menuItemId, quantity, unitPrice: item.price, unitCost: item.cost };
    });
    const totalCents = orderLines.reduce((sum, item) => sum + Math.round(Number(item.unitPrice) * 100) * item.quantity, 0);
    const totalAmount = new Prisma.Decimal((totalCents / 100).toFixed(2));
    let giftCard: { id: string; balance: Prisma.Decimal } | null = null;
    let giftCardCredit = new Prisma.Decimal(0);
    if (input.giftCardCode) {
      if (actor.role !== Role.CUSTOMER) throw new HttpError(403, "GIFT_CARD_CUSTOMER_ONLY", "Gift cards can only be redeemed by a customer checkout.");
      const codeHash = hashGiftCode(input.giftCardCode);
      await tx.$queryRaw`SELECT "id" FROM "GiftCard" WHERE "codeHash" = ${codeHash} FOR UPDATE`;
      const found = await tx.giftCard.findUnique({ where: { codeHash }, select: { id: true, balance: true, status: true } });
      if (!found || found.status !== "ACTIVE" || found.balance.lessThanOrEqualTo(0)) throw new HttpError(404, "GIFT_CARD_UNAVAILABLE", "That gift card code is not active or has no balance remaining.");
      giftCard = { id: found.id, balance: found.balance };
      giftCardCredit = Prisma.Decimal.min(found.balance, totalAmount);
      const nextBalance = found.balance.minus(giftCardCredit);
      await tx.giftCard.update({ where: { id: found.id }, data: { balance: nextBalance, ...(nextBalance.isZero() ? { status: "REDEEMED" } : {}) } });
    }
    const remainingDue = totalAmount.minus(giftCardCredit);
    const paymentEntries = [
      ...(giftCardCredit.greaterThan(0) ? [{ amount: giftCardCredit, method: PaymentMethod.GIFT_CARD, status: "PAID" as const }] : []),
      ...(remainingDue.greaterThan(0) ? [{ amount: remainingDue, method: input.paymentMethod ?? PaymentMethod.CASH, status: "PENDING" as const }] : []),
    ];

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
        payments: { create: paymentEntries },
      },
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        items: {
          select: { id: true, menuItemId: true, quantity: true, refundedQuantity: true, unitPrice: true, unitCost: true },
        },
      },
    });

    await tx.stockLog.createMany({
      data: sortedEntries.map(([menuItemId, quantity]) => ({
        menuItemId,
        orderId: created.id,
        kind: StockChangeType.SALE,
        delta: -quantity,
        reason: `Order #${created.orderNumber}`,
      })),
    });
    if (giftCard && giftCardCredit.greaterThan(0)) await tx.giftCardTransaction.create({ data: { giftCardId: giftCard.id, orderId: created.id, amount: giftCardCredit, type: "REDEMPTION" } });

    return { created, byId, tableId, tableLabel, reservationId, bookingCode, totalAmount, giftCardCredit };
  }, TX_OPTIONS);

  invalidateAnalyticsCaches();

  const { created, byId, tableId, tableLabel, reservationId, bookingCode, totalAmount, giftCardCredit } = committed;
  let queuePosition: number | undefined;
  if (input.mode === "ONLINE") {
    try {
      queuePosition = await prisma.order.count({
        where: {
          restaurantId: restaurant.id,
          mode: "ONLINE",
          status: { in: ACTIVE_QUEUE_STATUSES },
          OR: [{ createdAt: { lt: created.createdAt } }, { createdAt: created.createdAt, orderNumber: { lte: created.orderNumber } }],
        },
      });
    } catch (error) {
      console.error("Order was committed, but queue position could not be calculated.", { orderId: created.id }, error);
    }
  }
  try {
    publishOrderEvent({ restaurantId: restaurant.slug, orderId: created.id, userId: actor.userId, status: "PLACED", queuePosition });
  } catch (error) {
    console.error("Order was committed, but its live update could not be published.", { orderId: created.id }, error);
  }

  return {
    id: created.id,
    orderNumber: String(created.orderNumber),
    restaurantId: restaurant.slug,
    type: input.mode === "DINE_IN" ? "DINE_IN" : input.subtype!,
    mode: input.mode,
    subtype: input.subtype ?? null,
    status: "PLACED" as OrderStatus,
    createdAt: created.createdAt.toISOString(),
    customerName,
    tableId: tableId ?? undefined,
    tableLabel,
    reservationId: reservationId ?? undefined,
    bookingCode,
    total: Number(totalAmount),
    giftCardApplied: Number(giftCardCredit),
    items: created.items.map((item) => {
      const meta = byId.get(item.menuItemId)!;
      return {
        id: item.id,
        menuItemId: item.menuItemId,
        name: meta.name,
        category: meta.category,
        quantity: item.quantity,
        refundedQuantity: item.refundedQuantity,
        unitPrice: Number(item.unitPrice),
        unitCost: Number(item.unitCost),
      };
    }),
    queuePosition,
    estimatedMinutes: queuePosition ? queuePosition * 15 : undefined,
  };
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
  const rows = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { orderNumber: "desc" }],
    skip: options.skip,
    take: options.limit,
    select: orderSelect,
  });
  const needsCount = options.skip > 0 || rows.length === options.limit;
  const activeOnline = rows.filter((row) => row.restaurantId && row.mode === "ONLINE" && ACTIVE_QUEUE_STATUSES.includes(row.status));
  const [total, positions] = await Promise.all([
    needsCount ? prisma.order.count({ where }) : Promise.resolve(rows.length),
    queuePositions(activeOnline.map((row) => row.restaurantId!), activeOnline.map((row) => row.id)),
  ]);
  const formatted = rows.map((row) => ({ ...mapOrder(row), queuePosition: positions.get(row.id), estimatedMinutes: positions.get(row.id) ? positions.get(row.id)! * 15 : undefined }));
  return { orders: formatted, pagination: { page: options.page, limit: options.limit, total, pages: Math.ceil(total / options.limit) } };
}

export async function getOrder(actor: Actor, orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: orderSelect });
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (actor.role === Role.CUSTOMER && order.userId !== actor.userId) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  const position = order.mode === "ONLINE" && ACTIVE_QUEUE_STATUSES.includes(order.status) ? await prisma.order.count({ where: { restaurantId: order.restaurantId, mode: "ONLINE", status: { in: ACTIVE_QUEUE_STATUSES }, OR: [{ createdAt: { lt: order.createdAt } }, { createdAt: order.createdAt, orderNumber: { lt: order.orderNumber } }] } }) + 1 : undefined;
  return { ...mapOrder(order), queuePosition: position, estimatedMinutes: position ? position * 15 : undefined };
}

export async function updateOrderItems(actor: Actor, orderId: string, input: EditOrderItems) {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, restaurant: true, payments: true, refunds: { select: { id: true }, take: 1 } } });
    if (!order || (actor.role === Role.CUSTOMER && order.userId !== actor.userId)) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (!PENDING_START_STATUSES.includes(order.status)) throw new HttpError(409, "ORDER_ITEMS_LOCKED", "Items can only be edited before preparation starts.");
    const pending = order.payments.filter((payment) => payment.status === "PENDING");
    if (order.refunds.length || order.items.some((item) => item.refundedQuantity > 0) || order.payments.some((payment) => payment.status === "PAID" || payment.status === "REFUNDED") || pending.length > 1 || pending.some((payment) => !payment.amount.equals(order.totalAmount))) {
      throw new HttpError(409, "ORDER_PAYMENT_LOCKED", "Items cannot be edited after settlement or when multiple or partial payments are recorded.");
    }

    const snapshot = new Map(input.expectedItems.map((item) => [item.id, item.quantity]));
    if (snapshot.size !== order.items.length || order.items.some((item) => snapshot.get(item.id) !== item.quantity)) throw new HttpError(409, "ORDER_ITEMS_CHANGED", "The order items have changed. Reload the order before editing.");
    const original = new Map(order.items.map((item) => [item.id, item]));
    const remaining = new Set<string>();
    const deltas = new Map<string, number>();
    const quantityByItem = new Map<string, number>();
    const needsMenu = new Set<string>();
    for (const item of order.items) deltas.set(item.menuItemId, (deltas.get(item.menuItemId) ?? 0) - item.quantity);
    for (const item of input.items) {
      const previous = item.id ? original.get(item.id) : undefined;
      if (item.id && (!previous || previous.menuItemId !== item.menuItemId || remaining.has(item.id))) throw new HttpError(400, "ORDER_ITEM_INVALID", "Each existing order line can appear once, with its original menu item.");
      if (item.id) remaining.add(item.id);
      if (!previous) needsMenu.add(item.menuItemId);
      deltas.set(item.menuItemId, (deltas.get(item.menuItemId) ?? 0) + item.quantity);
      quantityByItem.set(item.menuItemId, (quantityByItem.get(item.menuItemId) ?? 0) + item.quantity);
    }
    if ([...quantityByItem.values()].some((quantity) => quantity > 100)) throw new HttpError(400, "QUANTITY_INVALID", "Each menu item quantity must be between 1 and 100.");
    for (const [menuItemId, delta] of deltas) if (delta > 0) needsMenu.add(menuItemId);
    const menu = needsMenu.size ? await tx.menuItem.findMany({
      where: { id: { in: [...needsMenu] }, restaurantId: order.restaurantId, isActive: true, ...(order.restaurant.hasBar ? {} : { isAlcoholic: false }) },
    }) : [];
    if (menu.length !== needsMenu.size) throw new HttpError(409, "MENU_ITEM_UNAVAILABLE", "One or more menu items are unavailable at this outlet.");
    const menuById = new Map(menu.map((item) => [item.id, item]));
    const lines = input.items.map(({ id, menuItemId, quantity }) => {
      const previous = id ? original.get(id)! : undefined;
      const unitPrice = previous?.unitPrice ?? menuById.get(menuItemId)!.price;
      const unitCost = previous?.unitCost ?? menuById.get(menuItemId)!.cost;
      return { id, menuItemId, quantity, unitPrice, unitCost };
    });
    const totalAmount = lines.reduce((total, line) => total.plus(line.unitPrice.times(line.quantity)), new Prisma.Decimal(0));

    await tx.order.update({ where: { id: order.id }, data: { totalAmount } });
    const stockChanges = [...deltas].filter(([, delta]) => delta !== 0).sort(([left], [right]) => left.localeCompare(right));
    for (const [menuItemId, delta] of stockChanges) {
      const changed = await tx.menuItem.updateMany({ where: { id: menuItemId, ...(delta > 0 ? { stockQuantity: { gte: delta } } : {}) }, data: { stockQuantity: { decrement: delta } } });
      if (!changed.count) throw new HttpError(409, "OUT_OF_STOCK", `${menuById.get(menuItemId)?.name ?? "A menu item"} does not have enough stock.`);
    }
    if (stockChanges.length) await tx.stockLog.createMany({ data: stockChanges.map(([menuItemId, delta]) => ({ menuItemId, orderId: order.id, kind: delta > 0 ? StockChangeType.SALE : StockChangeType.ADJUSTMENT, delta: -delta, reason: `Edited order #${order.orderNumber}` })) });
    const removedIds = order.items.filter((item) => !remaining.has(item.id)).map((item) => item.id);
    if (removedIds.length) await tx.orderItem.deleteMany({ where: { orderId: order.id, id: { in: removedIds } } });
    for (const { id, ...line } of lines) {
      if (id) {
        if (original.get(id)!.quantity !== line.quantity) await tx.orderItem.update({ where: { id }, data: { quantity: line.quantity } });
      } else {
        await tx.orderItem.create({ data: { ...line, orderId: order.id } });
      }
    }
    if (pending[0]) await tx.payment.update({ where: { id: pending[0].id }, data: { amount: totalAmount } });
    return tx.order.findUniqueOrThrow({ where: { id: order.id }, select: orderSelect });
  }, TX_OPTIONS);
  invalidateAnalyticsCaches();

  const result = mapOrder(updated);
  try {
    publishOrderEvent({ restaurantId: result.restaurantId, orderId: updated.id, userId: updated.userId ?? actor.userId, status: updated.status });
  } catch (error) {
    console.error("Order items were saved, but the live update could not be published.", { orderId }, error);
  }
  return result;
}

export async function changeOrderStatus(actor: Actor, orderId: string, requested: OrderStatus) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (requested === "CANCELLED") {
    if (existing.status === "CANCELLED" && (actor.role !== Role.CUSTOMER || existing.userId === actor.userId)) return getOrder(actor, orderId);
    if (actor.role === Role.CUSTOMER && (existing.userId !== actor.userId || !["PLACED", "PENDING"].includes(existing.status))) throw new HttpError(403, "CANCEL_NOT_ALLOWED", "You can cancel your order before the kitchen starts preparing it.");
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${existing.id}::uuid FOR UPDATE`;
      const statuses: OrderStatus[] = actor.role === Role.CUSTOMER ? PENDING_START_STATUSES : ACTIVE_QUEUE_STATUSES;
      const changed = await tx.order.updateMany({ where: { id: existing.id, status: { in: statuses } }, data: { status: "CANCELLED" } });
      if (!changed.count) throw new HttpError(409, "ORDER_ALREADY_FINISHED", "This order can no longer be cancelled.");
      const items = await tx.orderItem.findMany({ where: { orderId: existing.id }, orderBy: { menuItemId: "asc" } });
      for (const item of items) {
        const restock = item.quantity - item.refundedQuantity;
        if (restock <= 0) continue;
        await tx.menuItem.update({ where: { id: item.menuItemId }, data: { stockQuantity: { increment: restock } } });
        await tx.stockLog.create({ data: { menuItemId: item.menuItemId, orderId: existing.id, kind: StockChangeType.ADJUSTMENT, delta: restock, reason: `Cancelled order #${existing.orderNumber}` } });
      }
      const giftCardUses = await tx.giftCardTransaction.findMany({ where: { orderId: existing.id, type: "REDEMPTION" } });
      for (const use of giftCardUses) {
        await tx.giftCard.update({ where: { id: use.giftCardId }, data: { balance: { increment: use.amount }, status: "ACTIVE" } });
        await tx.giftCardTransaction.create({ data: { giftCardId: use.giftCardId, orderId: existing.id, amount: use.amount, type: "ADJUSTMENT" } });
      }
      await tx.payment.updateMany({ where: { orderId: existing.id, method: PaymentMethod.GIFT_CARD, status: "PAID" }, data: { status: "REFUNDED" } });
      await tx.payment.updateMany({ where: { orderId: existing.id, status: "PENDING" }, data: { status: "FAILED" } });
    }, TX_OPTIONS);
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
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${existing.id}::uuid FOR UPDATE`;
      const changed = await tx.order.updateMany({ where: { id: existing.id, status: existing.status }, data: { status: requested, ...(requested === "SERVED" || requested === "DELIVERED" ? { completedAt: new Date() } : {}) } });
      if (!changed.count) throw new HttpError(409, "ORDER_CHANGED", "This order has already changed. Refresh the order list.");
      if (["SERVED", "DELIVERED", "COMPLETED"].includes(requested)) await awardOrderPoints(tx, existing.id);
    }, TX_OPTIONS);
  }
  invalidateAnalyticsCaches();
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
  }, TX_OPTIONS);
}

export async function reviewRefund(actor: Actor, refundId: string, status: "APPROVED" | "REJECTED") {
  const reviewed = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${refundId}::uuid FOR UPDATE`;
    const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { order: true, items: { include: { orderItem: true }, orderBy: { orderItemId: "asc" } } } });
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
  }, TX_OPTIONS);
  invalidateAnalyticsCaches();
  return reviewed;
}

export async function onlineQueue(actor: Actor, restaurantKey: string) {
  const restaurant = await resolveRestaurant(restaurantKey);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const where: Prisma.OrderWhereInput = { restaurantId: restaurant.id, mode: "ONLINE", status: { in: ACTIVE_QUEUE_STATUSES }, ...(actor.role === Role.CUSTOMER ? { userId: actor.userId } : {}) };
  const rows = await prisma.order.findMany({ where, orderBy: [{ createdAt: "asc" }, { orderNumber: "asc" }], select: orderSelect });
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
  const refunds = await prisma.refund.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: options.skip,
    take: options.limit,
    include: {
      order: { select: { orderNumber: true, restaurant: { select: { slug: true, name: true } } } },
      requestedBy: { select: { name: true, email: true } },
      items: { include: { orderItem: { include: { menuItem: { select: { name: true } } } } } },
    },
  });
  const total = options.skip > 0 || refunds.length === options.limit ? await prisma.refund.count({ where }) : refunds.length;
  return { refunds: refunds.map((refund) => ({ id: refund.id, orderNumber: refund.order.orderNumber, restaurant: refund.order.restaurant, requestedBy: refund.requestedBy, reason: refund.reason, status: refund.status, amount: Number(refund.amount), createdAt: refund.createdAt.toISOString(), items: refund.items.map((line) => ({ name: line.orderItem.menuItem.name, quantity: line.quantity, amount: Number(line.amount) })) })), pagination: { page: options.page, limit: options.limit, total, pages: Math.ceil(total / options.limit) } };
}

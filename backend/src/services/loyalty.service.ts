import type { Prisma } from "@prisma/client";

async function addPoints(tx: Prisma.TransactionClient, userId: string, points: number, description: string, reference: { orderId?: string; reservationId?: string }) {
  const account = await tx.loyaltyAccount.upsert({ where: { userId }, create: { userId }, update: {}, select: { id: true } });
  await tx.loyaltyTransaction.create({ data: { accountId: account.id, points, type: "EARN", description, ...reference } });
  await tx.loyaltyAccount.update({ where: { id: account.id }, data: { points: { increment: points }, lifetimePoints: { increment: points } } });
}

export async function awardOrderPoints(tx: Prisma.TransactionClient, orderId: string) {
  const order = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, orderNumber: true, userId: true, totalAmount: true, status: true } });
  if (!order?.userId || !["SERVED", "DELIVERED", "COMPLETED"].includes(order.status)) return;
  if (await tx.loyaltyTransaction.findUnique({ where: { orderId: order.id }, select: { id: true } })) return;

  const points = Math.max(1, Math.floor(Number(order.totalAmount) / 100));
  await addPoints(tx, order.userId, points, `Order #${order.orderNumber} completed`, { orderId: order.id });
}

export async function awardReservationPoints(tx: Prisma.TransactionClient, reservationId: string) {
  const reservation = await tx.reservation.findUnique({ where: { id: reservationId }, select: { id: true, userId: true, status: true, bookingCode: true } });
  if (!reservation || reservation.status !== "COMPLETED") return;
  if (await tx.loyaltyTransaction.findUnique({ where: { reservationId }, select: { id: true } })) return;
  await addPoints(tx, reservation.userId, 5, `Reservation ${reservation.bookingCode} completed`, { reservationId });
}

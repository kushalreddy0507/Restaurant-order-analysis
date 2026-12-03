import type { OrderStatus } from "@prisma/client";

export const RESERVATION_SLOT_MINUTES = 90;
export const NO_SHOW_GRACE_MINUTES = 15;

export function overlaps(startA: number, endA: number, startB: number, endB: number) {
  return startA < endB && startB < endA;
}

export function canDeductStock(available: number, requested: number) {
  return Number.isInteger(requested) && requested > 0 && available >= requested;
}

export function nextOrderStatus(current: OrderStatus, dineIn: boolean): OrderStatus | null {
  if (current === "PLACED" || current === "PENDING") return "PREPARING";
  if (current === "PREPARING") return "READY";
  if (current === "READY") return dineIn ? "SERVED" : "DELIVERED";
  return null;
}

export function orderSubtotal(items: Array<{ quantity: number; unitPrice: number }>) {
  return Math.round(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) * 100) / 100;
}

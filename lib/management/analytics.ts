import type { ManagementState, Order, OrderType } from "./model";

export function dateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function currency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function lineGross(quantity: number, unitPrice: number) {
  return quantity * unitPrice;
}

export type DashboardOrderMode = "ALL" | "DINE_IN" | "ONLINE";
export type DateRange = { from: string; to: string; type: DashboardOrderMode };

export function getDashboardData(state: ManagementState, restaurantId: string, range: DateRange) {
  const soldBeforeRange = new Map<string, number>();
  for (const order of state.orders) {
    if (order.restaurantId !== restaurantId || order.status === "CANCELLED") continue;
    const key = dateKey(new Date(order.createdAt));
    if (key >= range.from || key > range.to) continue;
    for (const line of order.items) {
      soldBeforeRange.set(line.menuItemId, (soldBeforeRange.get(line.menuItemId) ?? 0) + Math.max(0, line.quantity - line.refundedQuantity));
    }
  }
  const orders = state.orders.filter((order) => {
    const key = dateKey(new Date(order.createdAt));
    return order.restaurantId === restaurantId && order.status !== "CANCELLED" &&
      (range.type === "ALL" || (range.type === "DINE_IN" ? order.type === "DINE_IN" : order.type !== "DINE_IN")) &&
      key >= range.from && key <= range.to;
  });
  const itemMap = new Map(state.menuItems.filter((item) => item.restaurantId === restaurantId).map((item) => [item.id, item]));
  const aggregate = new Map<string, { quantity: number; revenue: number; refundAmount: number; refundCount: number; cost: number }>();
  let grossRevenue = 0;
  let refundAmount = 0;
  const dayMap = new Map<string, number>();
  const hourMap = new Map<number, number>();
  for (const order of orders) {
    const day = dateKey(new Date(order.createdAt));
    for (const line of order.items) {
      const soldQuantity = Math.max(0, line.quantity - line.refundedQuantity);
      const gross = lineGross(line.quantity, line.unitPrice);
      const refunded = lineGross(line.refundedQuantity, line.unitPrice);
      const current = aggregate.get(line.menuItemId) ?? { quantity: 0, revenue: 0, refundAmount: 0, refundCount: 0, cost: 0 };
      current.quantity += soldQuantity;
      current.revenue += gross;
      current.refundAmount += refunded;
      current.refundCount += line.refundedQuantity;
      current.cost += soldQuantity * line.unitCost;
      aggregate.set(line.menuItemId, current);
      grossRevenue += gross;
      refundAmount += refunded;
      dayMap.set(day, (dayMap.get(day) ?? 0) + gross - refunded);
      hourMap.set(new Date(order.createdAt).getHours(), (hourMap.get(new Date(order.createdAt).getHours()) ?? 0) + soldQuantity);
    }
  }
  const itemRows = [...itemMap.values()].map((item) => {
    const stats = aggregate.get(item.id) ?? { quantity: 0, revenue: 0, refundAmount: 0, refundCount: 0, cost: 0 };
    const openingStock = Math.max(0, item.openingStock - (soldBeforeRange.get(item.id) ?? 0));
    return { ...item, ...stats, openingStock, netRevenue: stats.revenue - stats.refundAmount, remaining: Math.max(0, openingStock - stats.quantity), amountSpent: stats.cost };
  });
  const start = new Date(`${range.from}T12:00:00`);
  const end = new Date(`${range.to}T12:00:00`);
  const daily: { date: string; label: string; revenue: number }[] = [];
  const cursor = new Date(start);
  while (cursor <= end && daily.length < 120) {
    const key = dateKey(cursor);
    daily.push({ date: key, label: cursor.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), revenue: dayMap.get(key) ?? 0 });
    cursor.setDate(cursor.getDate() + 1);
  }
  const topItems = [...itemRows].sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  const refundItems = itemRows.filter((item) => item.refundCount > 0).sort((a, b) => b.refundAmount - a.refundAmount);
  const stockItems = [...itemRows].sort((a, b) => a.remaining - b.remaining).slice(0, 12);
  const peakHour = [...hourMap.entries()].sort((a, b) => b[1] - a[1])[0];
  const netRevenue = grossRevenue - refundAmount;
  return {
    orderCount: orders.length,
    grossRevenue,
    refundAmount,
    refundCount: itemRows.reduce((sum, item) => sum + item.refundCount, 0),
    netRevenue,
    averageOrderValue: orders.length ? netRevenue / orders.length : 0,
    totalSold: itemRows.reduce((sum, item) => sum + item.quantity, 0),
    lowStockCount: itemRows.filter((item) => item.remaining <= 8).length,
    daily,
    topItems,
    refundItems,
    stockItems,
    peakHour: peakHour?.[0] ?? null,
    itemRows,
  };
}

export function getCustomerRankings(state: ManagementState, restaurantId: string) {
  const sold = new Map<string, number>();
  for (const order of state.orders) {
    if (order.restaurantId !== restaurantId || order.status === "CANCELLED") continue;
    for (const line of order.items) sold.set(line.menuItemId, (sold.get(line.menuItemId) ?? 0) + line.quantity - line.refundedQuantity);
  }
  return sold;
}

export function activeOnlineOrders(state: ManagementState, restaurantId: string): Order[] {
  return state.orders
    .filter((order) => order.restaurantId === restaurantId && order.type !== "DINE_IN" && !["DELIVERED", "CANCELLED", "SERVED"].includes(order.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

import type { DirectoryRow, DirectorySection, DirectorySource } from "@/components/management/StudioWorkspace";
import type { ManagerOrderSource } from "@/components/management/ManagerOrderLedger";
import type { Payment, PaymentSource } from "@/components/management/OrderPayments";
import type { ItemMetric, StudioAnalyticsSource, StudioData } from "@/components/management/StudioAnalyticsSection";
import type { Order } from "./model";
import { createInitialState, RESTAURANTS } from "./sample-data";

export type ManagerDemoSources = { directory: DirectorySource; orders: ManagerOrderSource; analytics: StudioAnalyticsSource };
type DemoPayment = Payment & { orderId: string };
type PaidOrder = { order: Order; revenue: number };

const methods = ["CASH", "CARD", "UPI"] as const;
const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function total(order: Order) {
  return roundMoney(order.items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function localDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function groupSales<T extends string | number>(paid: PaidOrder[], keyFor: (order: Order) => T) {
  const totals = new Map<T, { revenue: number; orderCount: number }>();
  for (const { order, revenue } of paid) {
    const key = keyFor(order);
    const existing = totals.get(key) ?? { revenue: 0, orderCount: 0 };
    totals.set(key, { revenue: roundMoney(existing.revenue + revenue), orderCount: existing.orderCount + 1 });
  }
  return totals;
}

function paginate<T>(rows: T[], page: number, limit: number) {
  return { rows: rows.slice((page - 1) * limit, page * limit), pages: Math.ceil(rows.length / limit) };
}

export function createManagerDemo(): ManagerDemoSources {
  const initial = createInitialState();
  const orders = initial.orders;
  const records: Record<DirectorySection, DirectoryRow[]> = {
    restaurants: RESTAURANTS.map((outlet) => ({ ...outlet, address: outlet.city })),
    items: initial.menuItems.map((item) => ({ ...item, isAlcoholic: item.isBar, isActive: true })),
    categories: [...new Set(initial.menuItems.map((item) => item.category))].map((name, index) => ({ id: `demo-category-${index}`, name, description: "" })),
    customers: [...new Set(orders.map((order) => order.customerName))].map((name, index) => ({ id: `demo-customer-${index}`, name, email: `${name.toLowerCase()}@example.test`, phone: null })),
  };
  const payments: DemoPayment[] = orders.map((order, index) => ({
    id: `demo-payment-${index}`, orderId: order.id, order: { orderNumber: Number(order.orderNumber) },
    amount: total(order), method: methods[index % methods.length], status: order.status === "PLACED" ? "PENDING" : "PAID",
  }));
  let sequence = 0;

  function find(section: DirectorySection, id: string) {
    const row = records[section].find((item) => item.id === id);
    if (!row) throw new Error("This record is no longer available in the demo.");
    return row;
  }

  const directory: DirectorySource = {
    async list(section, { page, limit, restaurantId, search }) {
      let rows = records[section];
      if (section === "items") rows = rows.filter((item) => !restaurantId || item.restaurantId === restaurantId).map((item) => ({ ...item, restaurantName: find("restaurants", String(item.restaurantId)).name }));
      if (section === "categories") rows = rows.map((category) => ({ ...category, itemCount: records.items.filter((item) => item.category === category.name).length }));
      if (section === "customers") {
        const query = search?.trim().toLowerCase() ?? "";
        rows = rows.filter((customer) => [customer.name, customer.email, customer.phone].some((field) => String(field ?? "").toLowerCase().includes(query)))
          .map((customer) => ({ ...customer, orderCount: orders.filter((order) => order.customerName === customer.name).length }));
      }
      return paginate([...rows].sort((left, right) => left.name.localeCompare(right.name)), page, limit);
    },
    async save(section, values, id) {
      const current = id ? find(section, id) : undefined;
      const name = String(values.name ?? "").trim();
      if (name.length < 2) throw new Error("Enter a name with at least two characters.");
      const newId = section === "restaurants" ? current?.id ?? String(values.slug ?? "").trim().toLowerCase() : `demo-new-${++sequence}`;
      if (section === "restaurants" && !current && (!newId || records.restaurants.some((row) => row.id.toLowerCase() === newId))) throw new Error("Use a unique outlet code.");
      if (section === "categories" && records.categories.some((row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase())) throw new Error("A category with that name already exists.");
      if (section === "customers" && values.email && records.customers.some((row) => row.id !== id && String(row.email ?? "").toLowerCase() === String(values.email).toLowerCase())) throw new Error("A customer with that email already exists.");
      if (section === "items") {
        find("restaurants", String(current?.restaurantId ?? values.restaurantId));
        if (!records.categories.some((row) => row.name === values.category)) throw new Error("Choose an existing category.");
      }
      const submitted = { ...values, name, ...(section === "restaurants" ? { address: values.location } : {}) };
      if (!current) {
        records[section].push({ ...submitted, id: newId, name });
        return;
      }
      if (section === "categories") for (const item of records.items) if (item.category === current.name) item.category = name;
      if (section === "customers") for (const order of orders) if (order.customerName === current.name) order.customerName = name;
      Object.assign(current, submitted);
    },
    async remove(section, id) {
      const row = find(section, id);
      if (section === "items") { row.isActive = false; return; }
      if (section === "restaurants") {
        if (orders.some((order) => order.restaurantId === id)) throw new Error("This outlet has order history.");
        records.items = records.items.filter((item) => item.restaurantId !== id);
      }
      if (section === "categories" && records.items.some((item) => item.category === row.name)) throw new Error("Reassign this category’s menu items before deleting it.");
      if (section === "customers" && orders.some((order) => order.customerName === row.name)) throw new Error("This customer has order history.");
      records[section] = records[section].filter((item) => item.id !== id);
    },
  };

  function amountPaid(orderId: string, excluding?: string) {
    return roundMoney(payments.reduce((sum, payment) => payment.orderId === orderId && payment.id !== excluding && payment.status === "PAID" ? sum + payment.amount : sum, 0));
  }

  const paymentSource: PaymentSource = {
    async list(outletId, page) {
      const numbers = new Set(orders.filter((order) => order.restaurantId === outletId).map((order) => order.id));
      const results = paginate(payments.filter((payment) => numbers.has(payment.orderId)).reverse(), page, 25);
      return { payments: results.rows.map((payment) => ({ ...payment })), pages: results.pages };
    },
    async record({ orderId, amount, method, status }) {
      const order = orders.find((item) => item.id === orderId && item.status !== "CANCELLED");
      if (!order) throw new Error("Choose a demo order that can accept a payment.");
      if (!Number.isFinite(amount) || amount <= 0 || roundMoney(amount) !== amount || amount > total(order)) throw new Error("Enter a valid payment amount up to the order total.");
      if (status === "PAID" && roundMoney(amountPaid(orderId) + amount) > total(order)) throw new Error("Confirmed payments cannot exceed the order total.");
      payments.push({ id: `demo-new-payment-${++sequence}`, orderId, order: { orderNumber: Number(order.orderNumber) }, amount, method, status });
    },
    async update(id, status) {
      const payment = payments.find((item) => item.id === id);
      const order = orders.find((item) => item.id === payment?.orderId);
      if (!payment || !order) throw new Error("This demo payment is no longer available.");
      if (status === "PAID" && roundMoney(amountPaid(order.id, id) + payment.amount) > total(order)) throw new Error("Confirmed payments cannot exceed the order total.");
      payment.status = status;
      return status;
    },
  };

  const orderSource: ManagerOrderSource = {
    async outlets() { return records.restaurants.map(({ id, name }) => ({ id, name })); },
    async orders(outletId, page, limit) {
      const scoped = orders.filter((order) => order.restaurantId === outletId).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      const result = paginate(scoped, page, limit);
      return { orders: result.rows, pages: result.pages };
    },
    payments: paymentSource,
  };

  const analytics: StudioAnalyticsSource = async ({ outletId, from, to }) => {
    const allOrders = orders.filter((order) => {
      const date = localDay(new Date(order.createdAt));
      return order.status !== "CANCELLED" && date >= from && date <= to;
    });
    const scopedOrders = allOrders.filter((order) => !outletId || order.restaurantId === outletId);
    const allPaid = allOrders.map((order) => ({ order, revenue: amountPaid(order.id) })).filter(({ order, revenue }) => revenue > 0 && revenue >= total(order));
    const paid = allPaid.filter(({ order }) => !outletId || order.restaurantId === outletId);
    const revenue = roundMoney(paid.reduce((sum, order) => sum + order.revenue, 0));
    const daily = [...groupSales(paid, (order) => localDay(new Date(order.createdAt)))].map(([date, totals]) => ({ date, ...totals }));
    const months = [...groupSales(paid, (order) => localDay(new Date(order.createdAt)).slice(0, 7))].map(([month, totals]) => ({ month, ...totals, averageOrderValue: totals.revenue / totals.orderCount }));
    const weekdays = [...groupSales(paid, (order) => (new Date(order.createdAt).getDay() + 6) % 7 + 1)].map(([weekday, totals]) => ({ weekday, weekdayName: weekdayNames[weekday - 1], ...totals }));
    const dailyRevenue = daily.sort((a, b) => b.revenue - a.revenue || a.date.localeCompare(b.date)).map((day, index) => ({ ...day, salesRank: index + 1 }));
    const weekdaySales = weekdays.sort((a, b) => b.revenue - a.revenue || a.weekday - b.weekday).map((day, index) => ({ ...day, salesRank: index + 1 }));

    const items = new Map<string, ItemMetric>();
    for (const row of records.items) {
      if (!outletId || row.restaurantId === outletId) items.set(row.id, { itemId: row.id, name: row.name, category: String(row.category), outlet: find("restaurants", String(row.restaurantId)).name, quantity: 0, revenue: 0 });
    }
    for (const { order } of paid) for (const line of order.items) {
      const metric = items.get(line.menuItemId);
      if (!metric) continue;
      metric.quantity += line.quantity;
      metric.revenue = roundMoney(metric.revenue + line.quantity * line.unitPrice);
    }
    const sold = [...items.values()].filter((item) => item.quantity > 0);
    const categoryTotals = new Map<string, { category: string; quantity: number; revenue: number }>();
    for (const item of sold) {
      const category = categoryTotals.get(item.category) ?? { category: item.category, quantity: 0, revenue: 0 };
      category.quantity += item.quantity;
      category.revenue = roundMoney(category.revenue + item.revenue);
      categoryTotals.set(item.category, category);
    }
    const customerSpending = groupSales(paid, (order) => order.customerName);
    const customerCounts = new Map<string, number>();
    for (const order of scopedOrders) customerCounts.set(order.customerName, (customerCounts.get(order.customerName) ?? 0) + 1);
    const outletPaid = groupSales(allPaid, (order) => order.restaurantId);
    const groupRevenue = roundMoney(allPaid.reduce((sum, order) => sum + order.revenue, 0));
    const categories = [...categoryTotals.values()];
    const revenueRanks = new Map([...categories].sort((a, b) => b.revenue - a.revenue || a.category.localeCompare(b.category)).map((row, index) => [row.category, index + 1]));

    const result: StudioData = {
      summary: { totalRevenue: revenue, totalOrders: scopedOrders.length, paidOrderCount: paid.length, averageOrderValue: paid.length ? revenue / paid.length : 0 },
      bestDate: dailyRevenue[0] ?? null,
      bestWeekday: weekdaySales[0] ?? null,
      dailyRevenue: dailyRevenue.sort((a, b) => a.date.localeCompare(b.date)),
      monthlyRevenue: months.sort((a, b) => a.month.localeCompare(b.month)),
      weekdaySales: weekdaySales.sort((a, b) => a.weekday - b.weekday),
      topItems: [...sold].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name)).slice(0, 10),
      revenueByItem: [...sold].sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name)),
      rareItems: [...items.values()].sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name)).slice(0, 10),
      categoryPopularity: categories.sort((a, b) => b.quantity - a.quantity || a.category.localeCompare(b.category)).map((row, index) => ({ ...row, quantityRank: index + 1, revenueRank: revenueRanks.get(row.category) ?? index + 1 })),
      topCustomers: records.customers.map((customer) => ({ customerId: customer.id, name: customer.name, phone: null, email: typeof customer.email === "string" ? customer.email : null, orderCount: customerCounts.get(customer.name) ?? 0, totalSpend: customerSpending.get(customer.name)?.revenue ?? 0 })).filter((customer) => customer.orderCount > 0).sort((a, b) => b.orderCount - a.orderCount || b.totalSpend - a.totalSpend).slice(0, 10),
      outletComparison: records.restaurants.map((row) => {
        const outletRevenue = outletPaid.get(row.id)?.revenue ?? 0;
        const orderCount = allOrders.filter((order) => order.restaurantId === row.id).length;
        return { restaurantId: row.id, slug: row.id, restaurant: row.name, revenue: outletRevenue, orderCount, revenueShare: groupRevenue ? outletRevenue / groupRevenue * 100 : 0, orderShare: allOrders.length ? orderCount / allOrders.length * 100 : 0 };
      }),
    };
    return result;
  };

  return { directory, orders: orderSource, analytics };
}

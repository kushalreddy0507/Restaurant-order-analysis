import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "./prisma";

/* ------------------------------------------------------------------ */
/* Types shared with the frontend                                      */
/* ------------------------------------------------------------------ */

export type Kpis = {
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  orders: number;
  itemsSold: number;
  avgOrderValue: number;
  cancelled: number;
  cancellationRate: number;
  revenueDelta: number;
  ordersDelta: number;
};

export type TrendPoint = { date: string; revenue: number; orders: number };

export type CategorySlice = {
  category: string;
  revenue: number;
  quantity: number;
  share: number;
};

export type TypeSlice = {
  type: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  revenue: number;
  orders: number;
  share: number;
};

export type MenuRow = {
  id: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  quantity: number;
  revenue: number;
  profit: number;
  marginPct: number;
  mixPct: number;
  quadrant: "Star" | "Plowhorse" | "Puzzle" | "Dog";
};

export type HeatCell = { dow: number; hour: number; orders: number };

export type RecentOrder = {
  id: string;
  orderNumber: number;
  type: string;
  status: string;
  customerName: string | null;
  tableLabel: string | null;
  total: number;
  lines: number;
  createdAt: string;
};

export type Analytics = {
  days: number;
  kpis: Kpis;
  trend: TrendPoint[];
  categories: CategorySlice[];
  types: TypeSlice[];
  topItems: MenuRow[];
  lowItems: MenuRow[];
  menuMatrix: MenuRow[];
  quadrantCounts: Record<string, number>;
  heatmap: HeatCell[];
  peakHours: { hour: number; orders: number }[];
  recentOrders: RecentOrder[];
};

/* ------------------------------------------------------------------ */
/* SQL helpers                                                         */
/* ------------------------------------------------------------------ */

function periodStart(days: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

async function computeAnalytics(days: number): Promise<Analytics> {
  const start = periodStart(days);
  const end = new Date();
  end.setUTCHours(23, 59, 59, 999);
  const prevStart = new Date(start);
  prevStart.setUTCDate(prevStart.getUTCDate() - days);

  const [current, previous, statusCounts, trend, categories, types, itemStats, heatmap, recent] =
    await Promise.all([
      prisma.$queryRaw<
        { revenue: number; cost: number; orders: number; itemsSold: number }[]
      >`
        SELECT
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float AS revenue,
          COALESCE(SUM(oi.quantity * oi."unitCost"), 0)::float  AS cost,
          COUNT(DISTINCT o.id)::int                             AS orders,
          COALESCE(SUM(oi.quantity), 0)::int                    AS "itemsSold"
        FROM "Order" o
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        WHERE o.status = 'COMPLETED'
          AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
      `,
      prisma.$queryRaw<
        { revenue: number; orders: number }[]
      >`
        SELECT
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float AS revenue,
          COUNT(DISTINCT o.id)::int                             AS orders
        FROM "Order" o
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        WHERE o.status = 'COMPLETED'
          AND o."createdAt" >= ${prevStart} AND o."createdAt" < ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
      `,
      prisma.$queryRaw<{ total: number; cancelled: number }[]>`
        SELECT
          COUNT(*)::int                                        AS total,
          COUNT(*) FILTER (WHERE o.status = 'CANCELLED')::int   AS cancelled
        FROM "Order" o
        WHERE o."createdAt" >= ${start}
      `,
      prisma.$queryRaw<TrendPoint[]>`
        SELECT
          to_char(date_trunc('day', o."createdAt"), 'YYYY-MM-DD') AS date,
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float   AS revenue,
          COUNT(DISTINCT o.id)::int                               AS orders
        FROM "Order" o
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        WHERE o.status = 'COMPLETED' AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
        GROUP BY 1
        ORDER BY 1
      `,
      prisma.$queryRaw<
        { category: string; revenue: number; quantity: number }[]
      >`
        SELECT
          c.name                                                AS category,
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float  AS revenue,
          COALESCE(SUM(oi.quantity), 0)::int                     AS quantity
        FROM "Order" o
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        JOIN "MenuItem" m   ON m.id = oi."menuItemId"
        JOIN "Category" c   ON c.id = m."categoryId"
        WHERE o.status = 'COMPLETED' AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
        GROUP BY c.name
        ORDER BY revenue DESC
      `,
      prisma.$queryRaw<{ type: TypeSlice["type"]; revenue: number; orders: number }[]>`
        SELECT
          o.type::text                                          AS type,
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float  AS revenue,
          COUNT(DISTINCT o.id)::int                              AS orders
        FROM "Order" o
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        WHERE o.status = 'COMPLETED' AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
        GROUP BY o.type
      `,
      prisma.$queryRaw<
        {
          id: string;
          name: string;
          category: string;
          price: number;
          cost: number;
          quantity: number;
          revenue: number;
          profit: number;
        }[]
      >`
        SELECT
          m.id,
          m.name,
          c.name                                                AS category,
          m.price::float                                        AS price,
          m.cost::float                                         AS cost,
          COALESCE(SUM(oi.quantity), 0)::int                     AS quantity,
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float   AS revenue,
          COALESCE(SUM(oi.quantity * (oi."unitPrice" - oi."unitCost")), 0)::float AS profit
        FROM "MenuItem" m
        JOIN "Category" c   ON c.id  = m."categoryId"
        JOIN "OrderItem" oi ON oi."menuItemId" = m.id
        JOIN "Order" o      ON o.id  = oi."orderId"
        WHERE m."isActive" = true
          AND o.status = 'COMPLETED'
          AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
        GROUP BY m.id, m.name, c.name, m.price, m.cost
        ORDER BY revenue DESC
      `,
      prisma.$queryRaw<HeatCell[]>`
        SELECT
          EXTRACT(DOW FROM o."createdAt")::int  AS dow,
          EXTRACT(HOUR FROM o."createdAt")::int AS hour,
          COUNT(*)::int                         AS orders
        FROM "Order" o
        WHERE o.status = 'COMPLETED' AND o."createdAt" >= ${start}
          AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."orderId" = o.id AND p."status" = 'PAID'::"PaymentStatus"
            GROUP BY p."orderId" HAVING SUM(p."amount") >= o."totalAmount"
          )
        GROUP BY 1, 2
        ORDER BY 1, 2
      `,
      prisma.$queryRaw<
        {
          id: string;
          orderNumber: number;
          type: string;
          status: string;
          customerName: string | null;
          tableLabel: string | null;
          total: number;
          lines: number;
          createdAt: Date;
        }[]
      >`
        SELECT
          o.id,
          o."orderNumber",
          o.type::text        AS type,
          o.status::text      AS status,
          o."customerName",
          t.label             AS "tableLabel",
          COALESCE(SUM(oi.quantity * oi."unitPrice"), 0)::float AS total,
          COALESCE(SUM(oi.quantity), 0)::int                    AS lines,
          o."createdAt"
        FROM "Order" o
        LEFT JOIN "OrderItem" oi ON oi."orderId" = o.id
        LEFT JOIN "RestaurantTable" t ON t.id = o."tableId"
        WHERE o."createdAt" >= ${start}
        GROUP BY o.id, o."orderNumber", o.type, o.status, o."customerName", t.label, o."createdAt"
        ORDER BY o."createdAt" DESC
        LIMIT 8
      `,
    ]);

  const cur = current[0] ?? { revenue: 0, cost: 0, orders: 0, itemsSold: 0 };
  const prev = previous[0] ?? { revenue: 0, orders: 0 };
  const status = statusCounts[0] ?? { total: 0, cancelled: 0 };

  const revenue = Number(cur.revenue) || 0;
  const cost = Number(cur.cost) || 0;
  const orders = Number(cur.orders) || 0;
  const profit = revenue - cost;

  const totalItemRevenue = itemStats.reduce((s, i) => s + Number(i.revenue), 0);
  const totalItemQty = itemStats.reduce((s, i) => s + Number(i.quantity), 0);

  const menuMatrix: MenuRow[] = itemStats.map((i) => {
    const itemRevenue = Number(i.revenue) || 0;
    return {
      id: i.id,
      name: i.name,
      category: i.category,
      price: Number(i.price),
      cost: Number(i.cost),
      quantity: Number(i.quantity) || 0,
      revenue: itemRevenue,
      profit: Number(i.profit) || 0,
      marginPct: itemRevenue > 0 ? (Number(i.profit) / itemRevenue) * 100 : 0,
      mixPct: totalItemQty > 0 ? (Number(i.quantity) / totalItemQty) * 100 : 0,
      quadrant: "Dog",
    };
  });

  const avgMix = menuMatrix.length ? 100 / menuMatrix.length : 0;
  const avgMargin = menuMatrix.length
    ? menuMatrix.reduce((s, i) => s + i.marginPct, 0) / menuMatrix.length
    : 0;

  for (const row of menuMatrix) {
    const popular = row.mixPct >= avgMix;
    const profitable = row.marginPct >= avgMargin;
    row.quadrant = popular
      ? profitable
        ? "Star"
        : "Plowhorse"
      : profitable
        ? "Puzzle"
        : "Dog";
  }

  const quadrantCounts: Record<string, number> = {
    Star: 0,
    Plowhorse: 0,
    Puzzle: 0,
    Dog: 0,
  };
  for (const row of menuMatrix) quadrantCounts[row.quadrant]++;

  const bySales = [...menuMatrix].sort((a, b) => b.revenue - a.revenue);

  const hours = new Map<number, number>();
  for (const cell of heatmap) {
    hours.set(cell.hour, (hours.get(cell.hour) ?? 0) + Number(cell.orders));
  }
  const peakHours = [...hours.entries()]
    .map(([hour, count]) => ({ hour, orders: count }))
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 4);

  return {
    days,
    kpis: {
      revenue,
      cost,
      profit,
      marginPct: revenue > 0 ? (profit / revenue) * 100 : 0,
      orders,
      itemsSold: Number(cur.itemsSold) || 0,
      avgOrderValue: orders > 0 ? revenue / orders : 0,
      cancelled: Number(status.cancelled) || 0,
      cancellationRate:
        Number(status.total) > 0
          ? (Number(status.cancelled) / Number(status.total)) * 100
          : 0,
      revenueDelta:
        Number(prev.revenue) > 0
          ? ((revenue - Number(prev.revenue)) / Number(prev.revenue)) * 100
          : 0,
      ordersDelta:
        Number(prev.orders) > 0
          ? ((orders - Number(prev.orders)) / Number(prev.orders)) * 100
          : 0,
    },
    trend: trend.map((t) => ({
      date: t.date,
      revenue: Number(t.revenue),
      orders: Number(t.orders),
    })),
    categories: categories.map((c) => ({
      category: c.category,
      revenue: Number(c.revenue),
      quantity: Number(c.quantity),
      share: totalItemRevenue > 0 ? (Number(c.revenue) / totalItemRevenue) * 100 : 0,
    })),
    types: types.map((t) => ({
      type: t.type,
      revenue: Number(t.revenue),
      orders: Number(t.orders),
      share: revenue > 0 ? (Number(t.revenue) / revenue) * 100 : 0,
    })),
    topItems: bySales.slice(0, 6),
    lowItems: [...menuMatrix].sort((a, b) => a.revenue - b.revenue).slice(0, 5),
    menuMatrix,
    quadrantCounts,
    heatmap: heatmap.map((h) => ({ ...h, orders: Number(h.orders) })),
    peakHours,
    recentOrders: recent.map((r) => ({
      ...r,
      total: Number(r.total),
      lines: Number(r.lines),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

/*
 * Analytics runs nine aggregate queries over the order history. The data is
 * shared by every signed-in user and only changes when an order or menu item
 * is written, so cache each period in Next's data cache and invalidate the
 * tag from those mutations.
 */
const cachedAnalytics = unstable_cache(computeAnalytics, ["analytics"], {
  revalidate: 15,
  tags: ["analytics"],
});

export function getAnalytics(days = 30): Promise<Analytics> {
  return cachedAnalytics(days);
}

/** Bypass the data cache (used by the dashboard refresh button). */
export function getAnalyticsUncached(days = 30): Promise<Analytics> {
  return computeAnalytics(days);
}

/** Drop cached analytics after any write that affects revenue or margins. */
export function invalidateAnalytics() {
  revalidateTag("analytics");
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ElementType } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  Banknote,
  CircleDollarSign,
  RefreshCw,
  Receipt,
  ShoppingBag,
  Percent,
  AlertTriangle,
} from "lucide-react";
import type { Analytics } from "@/lib/analytics";
import { formatMoney, formatNumber, formatDateTime } from "@/lib/format";
import {
  Badge,
  Card,
  Delta,
  EmptyState,
  SectionHeader,
  Spinner,
  STATUS_TONE,
  TYPE_LABEL,
} from "./ui";
import { PeriodPicker } from "./PeriodPicker";
import { PALETTE } from "@/lib/chart-colors";

// Recharts is the heaviest dependency on this page. Loading each chart after
// the KPI cards lets the overview paint and hydrate before the chart code arrives.
const chartLoading = (height: number) =>
  function ChartLoading() {
    return <div className="skeleton rounded-lg" style={{ height }} />;
  };

const RevenueChart = dynamic(() => import("./Charts").then((m) => m.RevenueChart), {
  ssr: false,
  loading: chartLoading(260),
});
const CategoryDonut = dynamic(() => import("./Charts").then((m) => m.CategoryDonut), {
  ssr: false,
  loading: chartLoading(200),
});
const TypeBars = dynamic(() => import("./Charts").then((m) => m.TypeBars), {
  ssr: false,
  loading: chartLoading(140),
});
const HourlyBars = dynamic(() => import("./Charts").then((m) => m.HourlyBars), {
  ssr: false,
  loading: chartLoading(220),
});

function KpiCard({
  label,
  value,
  icon: Icon,
  delta,
  hint,
  accent,
}: {
  label: string;
  value: string;
  icon: ElementType;
  delta?: number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <Card className={accent ? "border-champagne-light bg-gradient-to-b from-cream/60 to-white" : ""}>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sage-text">
            {label}
          </p>
          <span
            className={
              accent
                ? "grid h-8 w-8 place-items-center rounded-lg bg-emerald text-ivory"
                : "grid h-8 w-8 place-items-center rounded-lg bg-cream text-sage-text"
            }
          >
            <Icon size={15} />
          </span>
        </div>
        <p className="mt-2 font-display text-2xl font-semibold tracking-tight tabular-nums text-emerald">
          {value}
        </p>
        <div className="mt-1.5 min-h-[16px] text-xs">
          {typeof delta === "number" ? (
            <Delta value={delta} />
          ) : (
            <span className="text-sage-text">{hint}</span>
          )}
        </div>
      </div>
    </Card>
  );
}

function Skeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="h-[108px] skeleton" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="h-[340px] skeleton lg:col-span-2" />
        <Card className="h-[340px] skeleton" />
      </div>
    </div>
  );
}

export function DashboardView({ initialData = null }: { initialData?: Analytics | null }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const loadedDays = useRef<number | null>(initialData ? 30 : null);
  const requestId = useRef(0);

  const load = useCallback(async (d: number, refresh = false) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/analytics?days=${d}${refresh ? "&refresh=1" : ""}`,
        { cache: "no-store" }
      );
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      if (id === requestId.current) setData(json);
    } catch {
      if (id === requestId.current) {
        setError("Could not load analytics. Check the database connection.");
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loadedDays.current === days) return;
    loadedDays.current = days;
    load(days);
  }, [days, load]);

  const k = data?.kpis;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
          <p className="text-sm text-sage-text">
            Revenue and order performance for the selected period.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodPicker
            value={days}
            onChange={(d) => setDays(d)}
          />
          <button
            onClick={() => load(days, true)}
            className="btn btn-ghost"
            disabled={loading}
            title="Refresh"
          >
            {loading ? <Spinner /> : <RefreshCw size={14} />}
          </button>
          <Link href="/orders" className="btn btn-primary">
            <Receipt size={15} /> New order
          </Link>
        </div>
      </div>

      {error ? (
        <Card className="p-6">
          <div className="flex items-center gap-3 text-sm text-red-700">
            <AlertTriangle size={18} />
            {error}
          </div>
          <p className="mt-2 text-xs text-sage-text">
            Make sure <code>DATABASE_URL</code> is set and the seed has been run.
          </p>
        </Card>
      ) : null}

      {loading && !data ? <Skeleton /> : null}

      {data && k ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <KpiCard
              label="Revenue"
              value={formatMoney(k.revenue)}
              icon={CircleDollarSign}
              delta={k.revenueDelta}
              accent
            />
            <KpiCard
              label="Orders"
              value={formatNumber(k.orders)}
              icon={Receipt}
              delta={k.ordersDelta}
            />
            <KpiCard
              label="Avg. order value"
              value={formatMoney(k.avgOrderValue)}
              icon={ShoppingBag}
              hint={`${formatNumber(k.itemsSold)} items sold`}
            />
            <KpiCard
              label="Gross margin"
              value={`${k.marginPct.toFixed(1)}%`}
              icon={Percent}
              hint={`${formatMoney(k.profit)} gross profit`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <SectionHeader
                title="Revenue trend"
                subtitle={`Daily revenue across the last ${days} days`}
                right={
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider text-sage-text">
                      Food cost
                    </p>
                    <p className="text-sm font-semibold">{formatMoney(k.cost)}</p>
                  </div>
                }
              />
              <div className="px-2 pb-3">
                <RevenueChart data={data.trend} />
              </div>
            </Card>

            <Card>
              <SectionHeader title="Revenue by category" subtitle="Share of total sales" />
              <div className="relative">
                <CategoryDonut data={data.categories} />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-4">
                  <p className="text-[10px] uppercase tracking-wider text-sage-text">
                    Total
                  </p>
                  <p className="text-lg font-semibold">{formatMoney(k.revenue)}</p>
                </div>
              </div>
              <div className="space-y-1.5 px-5 pb-4">
                {data.categories.slice(0, 5).map((c, i) => (
                  <div key={c.category} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: PALETTE[i % PALETTE.length] }}
                    />
                    <span className="text-sage-text">{c.category}</span>
                    <span className="ml-auto tabular-nums text-sage-text">
                      {c.share.toFixed(1)}%
                    </span>
                    <span className="w-16 text-right tabular-nums font-medium">
                      {formatMoney(c.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <SectionHeader
                title="Top menu items"
                subtitle="Ranked by revenue in the selected period"
                right={
                  <Link
                    href="/insights"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald hover:underline"
                  >
                    Full analysis <ArrowUpRight size={13} />
                  </Link>
                }
              />
              <div className="overflow-x-auto scroll-thin">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Item</th>
                      <th>Category</th>
                      <th className="text-right">Sold</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topItems.map((item, i) => (
                      <tr key={item.id}>
                        <td className="text-sage-text tabular-nums">{i + 1}</td>
                        <td className="font-medium">{item.name}</td>
                        <td className="text-sage-text">{item.category}</td>
                        <td className="text-right tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums font-medium">
                          {formatMoney(item.revenue)}
                        </td>
                        <td className="text-right">
                          <Badge tone={item.marginPct >= 60 ? "green" : item.marginPct >= 40 ? "amber" : "red"}>
                            {item.marginPct.toFixed(0)}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="space-y-4">
              <Card>
                <SectionHeader title="Order channels" subtitle="Revenue by order type" />
                <div className="px-3 pb-2">
                  <TypeBars data={data.types} />
                </div>
              </Card>
              <Card>
                <SectionHeader title="Busiest hours" subtitle="Orders served per hour" />
                <div className="px-2 pb-3">
                  <HourlyBars data={data.heatmap} />
                </div>
              </Card>
            </div>
          </div>

          <Card>
            <SectionHeader
              title="Recent orders"
              subtitle="Latest activity across all channels"
              right={
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald hover:underline"
                >
                  View all <ArrowUpRight size={13} />
                </Link>
              }
            />
            <div className="overflow-x-auto scroll-thin">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Table / customer</th>
                    <th>Placed</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="font-medium tabular-nums">#{o.orderNumber}</td>
                      <td className="text-sage-text">{TYPE_LABEL[o.type] ?? o.type}</td>
                      <td>
                        <Badge tone={STATUS_TONE[o.status] ?? "gray"}>
                          {o.status.toLowerCase()}
                        </Badge>
                      </td>
                      <td className="text-sage-text">
                        {o.tableLabel ?? o.customerName ?? "—"}
                      </td>
                      <td className="text-sage-text">{formatDateTime(o.createdAt)}</td>
                      <td className="text-right tabular-nums font-medium">
                        {formatMoney(o.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.recentOrders.length === 0 ? (
                <EmptyState
                  title="No orders yet"
                  hint="Create an order from the Orders page or run the seed script."
                  icon={<Banknote size={22} />}
                />
              ) : null}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}

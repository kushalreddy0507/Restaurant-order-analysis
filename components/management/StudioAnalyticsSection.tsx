"use client";

import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, CircleDollarSign, LoaderCircle, RefreshCw, ShoppingBag, TrendingUp } from "lucide-react";
import type { Restaurant } from "@/lib/management/model";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { currency } from "@/lib/management/analytics";
import { MetricCard, Panel, PanelHeading, StatusPill } from "./ManagementShared";

type ItemMetric = { itemId: string; name: string; category: string; outlet: string; quantity: number; revenue: number };
type StudioData = {
  summary: { totalRevenue: number; totalOrders: number; paidOrderCount: number; averageOrderValue: number };
  dailyRevenue: Array<{ date: string; revenue: number; orderCount: number; salesRank: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number; orderCount: number }>;
  weekdaySales: Array<{ weekday: number; weekdayName: string; revenue: number; orderCount: number; salesRank: number }>;
  bestDate: { date: string; revenue: number; orderCount: number } | null;
  bestWeekday: { weekdayName: string; revenue: number; orderCount: number } | null;
  topItems: ItemMetric[];
  revenueByItem: ItemMetric[];
  rareItems: ItemMetric[];
  categoryPopularity: Array<{ category: string; quantity: number; revenue: number; quantityRank: number; revenueRank: number }>;
  topCustomers: Array<{ customerId: string; name: string; phone: string | null; email: string | null; orderCount: number; totalSpend: number }>;
  outletComparison: Array<{ restaurantId: string; slug: string; restaurant: string; orderCount: number; revenue: number; revenueShare: number; orderShare: number }>;
};

function dateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function initialDates() {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 89);
  return { from: dateValue(from), to: dateValue(to) };
}

export function StudioAnalyticsSection({ restaurants }: { restaurants: Restaurant[] }) {
  const [outletId, setOutletId] = useState("");
  const [range, setRange] = useState(initialDates);
  const [data, setData] = useState<StudioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiClient.get<StudioData>("/analytics/studio", { params: { ...(outletId ? { restaurant_id: outletId } : {}), from: range.from, to: range.to, limit: 10 } })
      .then(({ data: result }) => { if (active) setData(result); })
      .catch((reason) => { if (active) setError(apiErrorMessage(reason, "Restaurant Studio analytics could not be loaded.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [outletId, range.from, range.to, refreshVersion]);

  const topRevenueItems = useMemo(() => data?.revenueByItem.slice(0, 10) ?? [], [data]);
  const bestItem = data?.topItems[0];
  const highestRevenueItem = topRevenueItems[0];
  const chartStyle = { backgroundColor: "var(--white)", borderRadius: 10, border: "1px solid var(--champagne)", color: "var(--ink)" };

  return <div className="mg-content-page mg-dashboard-page">
    <div className="mg-page-heading">
      <div><span className="mg-kicker">RESTAURANT STUDIO / SQL ANALYTICS</span><h1>Orders & menu performance</h1><p>Paid revenue, customer activity, and menu performance across every outlet.</p></div>
      <button className="mg-btn mg-btn-ghost" onClick={() => setRefreshVersion((version) => version + 1)} disabled={loading}><RefreshCw size={14} /> Refresh</button>
    </div>

    <div className="mg-dashboard-filters">
      <label><span>Outlet</span><select value={outletId} onChange={(event) => setOutletId(event.target.value)}><option value="">Restaurant Studio (All)</option>{restaurants.map((restaurant) => <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>)}</select></label>
      <div><CalendarDays size={16} /><span>Date range</span><input type="date" value={range.from} max={range.to} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} aria-label="Start date" /><span>to</span><input type="date" value={range.to} min={range.from} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} aria-label="End date" /></div>
      {loading ? <span className="mg-filter-caption" role="status"><LoaderCircle size={14} /> Updating SQL analytics…</span> : <span className="mg-filter-caption">Revenue includes fully paid orders only</span>}
    </div>
    {error ? <div className="mg-filter-caption" role="alert">{error}</div> : null}

    {data ? <>
      <div className="mg-metric-grid">
        <MetricCard label="Paid revenue" value={currency(data.summary.totalRevenue)} note={`${data.summary.paidOrderCount.toLocaleString("en-IN")} fully paid orders`} icon={<CircleDollarSign size={19} />} />
        <MetricCard label="Orders" value={data.summary.totalOrders.toLocaleString("en-IN")} note="Across selected outlets and dates" icon={<ShoppingBag size={19} />} tone="amber" />
        <MetricCard label="Average order value" value={currency(data.summary.averageOrderValue)} note="Paid revenue ÷ paid orders" icon={<TrendingUp size={19} />} tone="blue" />
        <MetricCard label="Best-selling item" value={bestItem?.name ?? "—"} note={bestItem ? `${bestItem.quantity.toLocaleString("en-IN")} units sold` : "No paid item sales"} icon={<BarChart3 size={19} />} tone="green" />
      </div>

      <div className="mg-chart-grid">
        <Panel className="mg-chart-panel"><PanelHeading title="Revenue by outlet" hint="Paid revenue and each outlet’s share of group revenue" />
          {data.outletComparison.length ? <div className="mg-chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.outletComparison} margin={{ top: 10, right: 14, left: 2, bottom: 4 }}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="restaurant" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} interval={0} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} width={48} /><Tooltip formatter={(value, name) => [name === "revenue" ? currency(Number(value)) : `${Number(value)}%`, name === "revenue" ? "Paid revenue" : "Revenue share"]} contentStyle={chartStyle} /><Bar dataKey="revenue" fill="var(--emerald)" radius={[6, 6, 0, 0]} barSize={38} /></BarChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>No outlet data</strong></div>}
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Outlet</th><th>Revenue</th><th>Revenue share</th><th>Orders</th><th>Order share</th></tr></thead><tbody>{data.outletComparison.map((outlet) => <tr key={outlet.restaurantId}><td><strong>{outlet.restaurant}</strong></td><td>{currency(outlet.revenue)}</td><td>{outlet.revenueShare.toFixed(2)}%</td><td>{outlet.orderCount}</td><td>{outlet.orderShare.toFixed(2)}%</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel className="mg-chart-panel"><PanelHeading title="Sales by weekday" hint="Paid revenue, ordered Monday through Sunday" action={data.bestWeekday ? <StatusPill tone="green">Peak · {data.bestWeekday.weekdayName.trim()}</StatusPill> : undefined} />
          {data.weekdaySales.length ? <div className="mg-chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.weekdaySales} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="weekdayName" tickFormatter={(value) => String(value).trim().slice(0, 3)} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} width={44} /><Tooltip formatter={(value) => [currency(Number(value)), "Paid revenue"]} contentStyle={chartStyle} /><Bar dataKey="revenue" fill="var(--champagne)" radius={[5, 5, 0, 0]} barSize={28} /></BarChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>No sales in this period</strong></div>}
          {data.bestDate ? <p className="mg-filter-caption">Best calendar date: <strong>{data.bestDate.date}</strong> · {currency(data.bestDate.revenue)}</p> : null}
        </Panel>
      </div>

      <div className="mg-chart-grid">
        <Panel className="mg-chart-panel"><PanelHeading title="Paid revenue trend" hint="Daily sales · INR" />
          {data.dailyRevenue.length ? <div className="mg-chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.dailyRevenue} margin={{ top: 12, right: 14, left: 0, bottom: 0 }}><defs><linearGradient id="studioRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.22} /><stop offset="95%" stopColor="var(--emerald)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="date" tickFormatter={(value) => new Date(`${value}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} minTickGap={22} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} width={46} /><Tooltip formatter={(value) => [currency(Number(value)), "Paid revenue"]} contentStyle={chartStyle} /><Area type="monotone" dataKey="revenue" stroke="var(--emerald)" strokeWidth={2.5} fill="url(#studioRevenue)" /></AreaChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>No paid revenue in this period</strong></div>}
        </Panel>
        <Panel className="mg-chart-panel"><PanelHeading title="Category popularity" hint="Quantity and paid menu-item revenue" />
          {data.categoryPopularity.length ? <div className="mg-bar-chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.categoryPopularity} layout="vertical" margin={{ top: 8, right: 18, left: 4, bottom: 0 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} /><YAxis type="category" dataKey="category" width={116} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--ink)" }} /><Tooltip formatter={(value, name) => [name === "revenue" ? currency(Number(value)) : Number(value), name === "revenue" ? "Revenue" : "Units"]} contentStyle={chartStyle} /><Bar dataKey="quantity" fill="var(--emerald)" radius={[0, 5, 5, 0]} barSize={13} /><Bar dataKey="revenue" fill="var(--champagne)" radius={[0, 5, 5, 0]} barSize={13} /></BarChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>No category sales in this period</strong></div>}
          {data.categoryPopularity[0] ? <p className="mg-filter-caption">Top by quantity: <strong>{data.categoryPopularity[0].category}</strong> · {data.categoryPopularity[0].quantity} units</p> : null}
        </Panel>
      </div>

      <div className="mg-chart-grid">
        <Panel className="mg-inventory-panel"><PanelHeading title="Top 10 items by quantity" hint="Best-selling menu items from paid orders" />
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>#</th><th>Item</th><th>Category</th><th>Outlet</th><th>Units</th><th>Revenue</th></tr></thead><tbody>{data.topItems.map((item, index) => <tr key={item.itemId}><td>{index + 1}</td><td><strong>{item.name}</strong></td><td>{item.category}</td><td>{item.outlet}</td><td>{item.quantity}</td><td>{currency(item.revenue)}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel className="mg-inventory-panel"><PanelHeading title="Highest-revenue items" hint="Ranked by quantity × recorded unit price" />
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>#</th><th>Item</th><th>Category</th><th>Units</th><th>Revenue</th></tr></thead><tbody>{topRevenueItems.map((item, index) => <tr key={item.itemId}><td>{index + 1}</td><td><strong>{item.name}</strong></td><td>{item.category}</td><td>{item.quantity}</td><td>{currency(item.revenue)}</td></tr>)}</tbody></table></div>
          {highestRevenueItem ? <p className="mg-filter-caption">Top revenue item: <strong>{highestRevenueItem.name}</strong> · {currency(highestRevenueItem.revenue)}</p> : null}
        </Panel>
      </div>

      <div className="mg-chart-grid">
        <Panel className="mg-inventory-panel"><PanelHeading title="Rarely ordered items" hint="Bottom 10 items, including menu items with zero paid orders" />
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Item</th><th>Category</th><th>Outlet</th><th>Units</th><th>Revenue</th></tr></thead><tbody>{data.rareItems.map((item) => <tr key={item.itemId}><td><strong>{item.name}</strong></td><td>{item.category}</td><td>{item.outlet}</td><td>{item.quantity}</td><td>{currency(item.revenue)}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel className="mg-inventory-panel"><PanelHeading title="Top customers" hint="Ranked by paid order count, then total spend" />
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Customer</th><th>Contact</th><th>Paid orders</th><th>Total spend</th></tr></thead><tbody>{data.topCustomers.map((customer) => <tr key={customer.customerId}><td><strong>{customer.name}</strong></td><td>{customer.email ?? customer.phone ?? "—"}</td><td>{customer.orderCount}</td><td>{currency(customer.totalSpend)}</td></tr>)}</tbody></table></div>
        </Panel>
      </div>

      <Panel className="mg-inventory-panel"><PanelHeading title="Monthly revenue" hint="Paid order totals by calendar month" />
        <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Month</th><th>Paid revenue</th><th>Paid orders</th><th>Average order value</th></tr></thead><tbody>{data.monthlyRevenue.map((month) => <tr key={month.month}><td><strong>{month.month}</strong></td><td>{currency(month.revenue)}</td><td>{month.orderCount}</td><td>{currency(month.orderCount ? month.revenue / month.orderCount : 0)}</td></tr>)}</tbody></table></div>
      </Panel>
    </> : loading ? <Panel><div className="mg-loading" role="status"><LoaderCircle size={18} /> Loading outlet analytics…</div></Panel> : <Panel><div className="mg-empty"><strong>Analytics could not be loaded.</strong></div></Panel>}
  </div>;
}

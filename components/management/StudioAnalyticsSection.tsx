"use client";

import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, CircleDollarSign, LoaderCircle, RefreshCw, ShoppingBag, TrendingUp } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { currency } from "@/lib/management/analytics";
import { initialStudioReportSettings, type StudioReportFilters, type StudioReportSettings } from "@/lib/management/studio-report";
import { MetricCard, Panel, PanelHeading, StatusPill } from "./ManagementShared";

export type ItemMetric = { itemId: string; name: string; category: string; outlet: string; quantity: number; revenue: number };
export type StudioData = {
  summary: { totalRevenue: number; totalOrders: number; paidOrderCount: number; averageOrderValue: number };
  dailyRevenue: Array<{ date: string; revenue: number; orderCount: number; salesRank: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number; orderCount: number; averageOrderValue?: number }>;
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
export type StudioAnalyticsSource = (filters: StudioReportFilters) => Promise<StudioData>;
type ReportSnapshot = { filters: StudioReportFilters; data: StudioData };
type ReportResult = { request: string; snapshot: ReportSnapshot | null; error: string };

const loadLiveAnalytics: StudioAnalyticsSource = async ({ outletId, from, to }) => {
  const { data } = await apiClient.get<StudioData>("/analytics/studio", { params: { ...(outletId ? { restaurant_id: outletId } : {}), from, to, limit: 10 } });
  return data;
};

const chartStyle = { backgroundColor: "var(--white)", borderRadius: 10, border: "1px solid var(--champagne)", color: "var(--ink)" };
const axisStyle = { fontSize: 10, fill: "var(--sage-text)" };
const dayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const reportDateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const quantityFormat = new Intl.NumberFormat("en-IN");

export function StudioAnalyticsSection({ loadAnalytics = loadLiveAnalytics, settings }: {
  loadAnalytics?: StudioAnalyticsSource;
  settings?: { value: StudioReportSettings; onChange: (settings: StudioReportSettings) => void };
}) {
  const [defaultSettings, setDefaultSettings] = useState(initialStudioReportSettings);
  const reportSettings = settings?.value ?? defaultSettings;
  const setSettings = settings?.onChange ?? setDefaultSettings;
  const { outletId, from, to, revenueInterval, categoryMetric } = reportSettings;
  const [result, setResult] = useState<ReportResult>({ request: "", snapshot: null, error: "" });
  const [refreshVersion, setRefreshVersion] = useState(0);
  const invalidRange = !from || !to || from > to;
  const request = JSON.stringify([outletId, from, to, refreshVersion]);
  const loading = !invalidRange && result.request !== request;
  const error = !invalidRange && result.request === request ? result.error : "";
  const snapshot = result.snapshot;
  const data = snapshot?.data;

  useEffect(() => {
    if (invalidRange) return;
    let active = true;
    const filters = { outletId, from, to };
    loadAnalytics(filters)
      .then((data) => { if (active) setResult({ request, snapshot: { filters, data }, error: "" }); })
      .catch((reason) => {
        if (active) setResult((previous) => ({ ...previous, request, error: apiErrorMessage(reason, "Try again in a moment.") }));
      });
    return () => { active = false; };
  }, [loadAnalytics, outletId, from, to, invalidRange, request]);

  function refresh() {
    setRefreshVersion((version) => version + 1);
  }

  function changeFilters(changes: Partial<StudioReportFilters>) {
    setSettings({ ...reportSettings, ...changes });
    refresh();
  }

  const topRevenueItems = useMemo(() => data?.revenueByItem.slice(0, 10) ?? [], [data]);
  const bestItem = data?.topItems[0];
  const highestRevenueItem = topRevenueItems[0];
  const categoryRank = categoryMetric === "quantity" ? "quantityRank" : "revenueRank";
  const rankedCategories = useMemo(() => [...(data?.categoryPopularity ?? [])].sort((left, right) => left[categoryRank] - right[categoryRank]), [data, categoryRank]);
  const revenueByDay = revenueInterval === "daily";
  const revenueTrend = revenueByDay ? data?.dailyRevenue : data?.monthlyRevenue;
  const categoryLabel = categoryMetric === "quantity" ? "Units sold" : "Revenue";
  const formatCategoryValue = categoryMetric === "quantity" ? quantityFormat.format : currency;
  const appliedOutlet = snapshot?.filters.outletId
    ? snapshot.data.outletComparison.find((outlet) => outlet.slug === snapshot.filters.outletId)?.restaurant ?? snapshot.filters.outletId
    : "All outlets";

  return <div className="mg-content-page mg-dashboard-page">
    <div className="mg-page-heading mg-report-heading">
      <div><h1>Revenue &amp; Analytics</h1><p>Track paid sales, orders, and menu performance.</p></div>
      {error ? null : <button className="mg-btn mg-btn-ghost" type="button" onClick={refresh} disabled={loading || invalidRange}><RefreshCw size={14} /> Refresh</button>}
    </div>

    <div className="mg-dashboard-filters">
      <label><span>Outlet</span><select value={outletId} onChange={(event) => changeFilters({ outletId: event.target.value })}><option value="">Restaurant Studio (All outlets)</option>{data?.outletComparison.map((outlet) => <option key={outlet.restaurantId} value={outlet.slug}>{outlet.restaurant}</option>)}</select></label>
      <fieldset className="mg-report-dates">
        <legend className="sr-only">Report dates</legend>
        <CalendarDays size={16} aria-hidden="true" />
        <label><span>Start date</span><input type="date" value={from} max={to || undefined} onChange={(event) => changeFilters({ from: event.target.value })} aria-invalid={invalidRange} aria-describedby={invalidRange ? "studio-report-date-error" : undefined} /></label>
        <label><span>End date</span><input type="date" value={to} min={from || undefined} onChange={(event) => changeFilters({ to: event.target.value })} aria-invalid={invalidRange} aria-describedby={invalidRange ? "studio-report-date-error" : undefined} /></label>
      </fieldset>
      <span className="mg-filter-caption">Revenue includes fully paid orders only.</span>
    </div>
    {invalidRange ? <p id="studio-report-date-error" className="mg-auth-notice error" role="alert">Choose a start date on or before the end date.</p> : null}
    {error ? <div className="mg-report-error"><div role="alert"><strong>{snapshot ? "Update failed. Showing the previous report." : "We couldn’t load this report."}</strong><p>{error}</p></div><button type="button" className="mg-btn mg-btn-ghost" onClick={refresh}>Retry</button></div> : null}
    {(snapshot || loading) ? <div className="mg-report-scope">
      {snapshot ? <p><strong>Applied report</strong><span>{appliedOutlet} · {reportDateFormat.format(new Date(snapshot.filters.from))} – {reportDateFormat.format(new Date(snapshot.filters.to))}</span></p> : null}
      {loading ? <span className="mg-report-status" role="status"><LoaderCircle size={14} /> {snapshot ? "Updating report…" : "Loading report…"}</span> : null}
    </div> : null}

    {data ? <section className="mg-content-page mg-report-results" aria-label="Report results" aria-busy={loading}>
      <div className="mg-metric-grid">
        <MetricCard label="Total paid revenue" value={currency(data.summary.totalRevenue)} note={`${data.summary.paidOrderCount.toLocaleString("en-IN")} fully paid orders`} icon={<CircleDollarSign size={19} />} />
        <MetricCard label="Total orders" value={data.summary.totalOrders.toLocaleString("en-IN")} note="Non-cancelled orders" icon={<ShoppingBag size={19} />} tone="amber" />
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
        <Panel className="mg-chart-panel">
          <PanelHeading title="Paid revenue trend" hint="Sales in INR" action={
            <select className="mg-simple-select" aria-label="Revenue interval" value={revenueInterval} onChange={(event) => setSettings({ ...reportSettings, revenueInterval: event.target.value as StudioReportSettings["revenueInterval"] })}>
              <option value="daily">Daily</option>
              <option value="monthly">Monthly</option>
            </select>
          } />
          {revenueTrend?.length ? <div className="mg-chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrend} margin={{ top: 12, right: 14, left: 0, bottom: 0 }}>
                <defs><linearGradient id="studioRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.22} /><stop offset="95%" stopColor="var(--emerald)" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey={revenueByDay ? "date" : "month"} tickFormatter={(value: string) => revenueByDay ? dayFormat.format(new Date(value)) : monthFormat.format(new Date(`${value}-01`))} tickLine={false} axisLine={false} tick={axisStyle} minTickGap={22} />
                <YAxis tickLine={false} axisLine={false} tick={axisStyle} width={56} />
                <Tooltip formatter={(value) => [currency(Number(value)), "Paid revenue"]} contentStyle={chartStyle} />
                <Area type="monotone" dataKey="revenue" stroke="var(--emerald)" strokeWidth={2.5} fill="url(#studioRevenue)" />
              </AreaChart>
            </ResponsiveContainer>
          </div> : <div className="mg-empty"><strong>No paid revenue in this period</strong></div>}
        </Panel>
        <Panel className="mg-chart-panel">
          <PanelHeading title="Category popularity" hint="Menu items from fully paid orders" action={
            <select className="mg-simple-select" aria-label="Category ranking metric" value={categoryMetric} onChange={(event) => setSettings({ ...reportSettings, categoryMetric: event.target.value as StudioReportSettings["categoryMetric"] })}>
              <option value="quantity">Units sold</option>
              <option value="revenue">Revenue</option>
            </select>
          } />
          {rankedCategories.length ? <div className="mg-bar-chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rankedCategories} layout="vertical" margin={{ top: 8, right: 18, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--line)" horizontal={false} />
                <XAxis type="number" tickFormatter={formatCategoryValue} tickLine={false} axisLine={false} tick={axisStyle} />
                <YAxis type="category" dataKey="category" width={116} tickLine={false} axisLine={false} tick={axisStyle} />
                <Tooltip formatter={(value) => [formatCategoryValue(Number(value)), categoryLabel]} contentStyle={chartStyle} />
                <Bar dataKey={categoryMetric} fill="var(--emerald)" radius={[0, 5, 5, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <div className="mg-empty"><strong>No category sales in this period</strong></div>}
        </Panel>
      </div>

      <div className="mg-chart-grid">
        <Panel className="mg-inventory-panel mg-chart-panel"><PanelHeading title="Top 10 items by quantity" hint="Best-selling menu items from paid orders" />
          {data.topItems.length ? <div className="mg-bar-chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topItems} layout="vertical" margin={{ top: 4, right: 18, bottom: 0, left: 4 }}>
                <CartesianGrid stroke="var(--line)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={axisStyle} />
                <YAxis type="category" dataKey="name" width={122} interval={0} tickLine={false} axisLine={false} tick={axisStyle} tickFormatter={(value: string) => value.length > 19 ? `${value.slice(0, 18)}…` : value} />
                <Tooltip formatter={(value) => [quantityFormat.format(Number(value)), "Units sold"]} labelFormatter={(name, payload) => payload[0]?.payload.outlet ? `${name} · ${payload[0].payload.outlet}` : name} contentStyle={chartStyle} />
                <Bar dataKey="quantity" fill="var(--emerald)" radius={[0, 5, 5, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <div className="mg-empty"><strong>No paid item sales in this period</strong></div>}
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
        <Panel className="mg-inventory-panel"><PanelHeading title="Top customers" hint="Ranked by non-cancelled orders, then paid spend" />
          <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Customer</th><th>Contact</th><th>Orders</th><th>Paid spend</th></tr></thead><tbody>{data.topCustomers.map((customer) => <tr key={customer.customerId}><td><strong>{customer.name}</strong></td><td>{customer.email ?? customer.phone ?? "—"}</td><td>{customer.orderCount}</td><td>{currency(customer.totalSpend)}</td></tr>)}</tbody></table></div>
        </Panel>
      </div>

      <Panel className="mg-inventory-panel"><PanelHeading title="Monthly revenue" hint="Paid order totals by calendar month" />
        <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Month</th><th>Paid revenue</th><th>Paid orders</th><th>Average order value</th></tr></thead><tbody>{data.monthlyRevenue.map((month) => <tr key={month.month}><td><strong>{month.month}</strong></td><td>{currency(month.revenue)}</td><td>{month.orderCount}</td><td>{month.averageOrderValue === undefined ? "—" : currency(month.averageOrderValue)}</td></tr>)}</tbody></table></div>
      </Panel>
    </section> : loading ? <div className="mg-metric-grid" aria-hidden="true">{[1, 2, 3, 4].map((item) => <div className="mg-metric-card mg-metric-skeleton" key={item}><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</div> : null}
  </div>;
}

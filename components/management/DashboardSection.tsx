"use client";

import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarDays, CircleDollarSign, Download, Package, RefreshCw, ShoppingBag, TrendingUp } from "lucide-react";
import type { DashboardOrderMode, DateRange } from "@/lib/management/analytics";
import type { ManagementState } from "@/lib/management/model";
import { currency, getDashboardData } from "@/lib/management/analytics";
import { MetricCard, Panel, PanelHeading, StatusPill } from "./ManagementShared";

type PendingRefund = { id: string; orderNumber: number; restaurant?: { name: string }; requestedBy: { name: string; email: string }; reason: string; amount: number; createdAt: string; items: Array<{ name: string; quantity: number; amount: number }> };
export type DashboardApiData = {
  summary: { totalRevenue: number; refundAmount: number; refundCount: number; refundUnits: number; netRevenue: number; orderCount: number; averageOrderValue: number; totalSold: number; peakHour: number | null };
  revenueItems: Array<{ itemId: string; name: string; category: string; quantity: number; refundedQuantity: number; revenue: number; netRevenue: number; refundAmount: number }>;
  topItems: Array<{ itemId: string; name: string; category: string; quantity: number }>;
  timeline: Array<{ date: string; netRevenue: number }>;
  stock: Array<{ itemId: string; name: string; category: string; openingStock: number; sold: number; remaining: number; amountSpent: number; lowStock: boolean }>;
};

export function DashboardSection({ state, restaurantId, range, onRange, onRefund, onDownload, refundRequests, onReviewRefund, apiData, analyticsLoading, analyticsError }: {
  state: ManagementState;
  restaurantId: string;
  range: DateRange;
  onRange: (next: DateRange) => void;
  onRefund: (menuItemId: string) => void;
  onDownload: () => void;
  refundRequests: PendingRefund[];
  onReviewRefund: (id: string, status: "APPROVED" | "REJECTED") => void;
  apiData: DashboardApiData | null;
  analyticsLoading: boolean;
  analyticsError: string;
}) {
  const data = useMemo(() => {
    if (!apiData) return getDashboardData(state, restaurantId, range);
    const sales = new Map(apiData.revenueItems.map((item) => [item.itemId, item]));
    const stock = new Map(apiData.stock.map((item) => [item.itemId, item]));
    const itemRows = state.menuItems.filter((item) => item.restaurantId === restaurantId).map((item) => {
      const sale = sales.get(item.id);
      const inventory = stock.get(item.id);
      return {
        ...item,
        openingStock: inventory?.openingStock ?? item.openingStock,
        quantity: Math.max(0, (sale?.quantity ?? 0) - (sale?.refundedQuantity ?? 0)),
        revenue: sale?.revenue ?? 0,
        refundAmount: sale?.refundAmount ?? 0,
        refundCount: sale?.refundedQuantity ?? 0,
        remaining: inventory?.remaining ?? item.stockQuantity,
        amountSpent: inventory?.amountSpent ?? 0,
        netRevenue: sale?.netRevenue ?? 0,
      };
    });
    return {
      orderCount: apiData.summary.orderCount,
      grossRevenue: apiData.summary.totalRevenue,
      refundAmount: apiData.summary.refundAmount,
      refundCount: apiData.summary.refundUnits,
      netRevenue: apiData.summary.netRevenue,
      averageOrderValue: apiData.summary.averageOrderValue,
      totalSold: apiData.summary.totalSold,
      lowStockCount: apiData.stock.filter((item) => item.lowStock).length,
      daily: apiData.timeline.map((item) => ({ date: item.date, label: new Date(item.date + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }), revenue: item.netRevenue })),
      topItems: apiData.topItems.map((item) => ({ ...item })),
      refundItems: apiData.revenueItems.filter((item) => item.refundedQuantity > 0),
      stockItems: [...apiData.stock].sort((a, b) => a.remaining - b.remaining).slice(0, 12),
      peakHour: apiData.summary.peakHour,
      itemRows,
    };
  }, [apiData, state, restaurantId, range]);
  const eligibleRefund = (itemId: string) => state.orders.some((order) => order.restaurantId === restaurantId && ["SERVED", "DELIVERED", "COMPLETED"].includes(order.status) && order.items.some((line) => line.menuItemId === itemId && line.refundedQuantity < line.quantity));
  const hourLabel = data.peakHour === null ? "—" : `${data.peakHour % 12 || 12}:00 ${data.peakHour >= 12 ? "pm" : "am"}`;
  const modeLabel = range.type === "ALL" ? "All order modes" : range.type === "ONLINE" ? "Online orders" : "Dine-in";
  return <div className="mg-content-page mg-dashboard-page">
    <div className="mg-page-heading"><div><span className="mg-kicker">OWNER’S OFFICE / LIVE NUMBERS</span><h1>Good morning, Chef.</h1><p>A clear view of what’s selling, what’s moving, and what needs a restock.</p></div><div className="mg-heading-actions"><button className="mg-btn mg-btn-ghost" onClick={onDownload}><Download size={14} /> Download sample CSV</button></div></div>
    <div className="mg-dashboard-filters"><div><CalendarDays size={16} /><span>Date range</span><input type="date" value={range.from} max={range.to} onChange={(event) => onRange({ ...range, from: event.target.value })} aria-label="Start date" /><span>to</span><input type="date" value={range.to} min={range.from} onChange={(event) => onRange({ ...range, to: event.target.value })} aria-label="End date" /></div><label><span>Order mode</span><select value={range.type} onChange={(event) => onRange({ ...range, type: event.target.value as DashboardOrderMode })}><option value="ALL">All modes</option><option value="DINE_IN">Dine-in</option><option value="ONLINE">Online orders</option></select></label><span className="mg-filter-caption">Updates with every order and refund</span></div>
    {analyticsLoading ? <div className="mg-filter-caption" role="status">Refreshing live dashboard data…</div> : null}
    {analyticsError ? <div className="mg-filter-caption" role="alert">{analyticsError}</div> : null}
    {refundRequests.length ? <Panel className="mg-refund-requests"><PanelHeading title="Refunds awaiting review" hint={`${refundRequests.length} customer request${refundRequests.length === 1 ? "" : "s"} pending`} />{refundRequests.map((refund) => <div className="mg-refund-request-row" key={refund.id}><div><strong>Order #{refund.orderNumber} · {refund.requestedBy.name}</strong><small>{refund.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")} · {currency(refund.amount)}</small><small>{refund.reason}</small></div><div><button className="mg-btn mg-btn-ghost" onClick={() => onReviewRefund(refund.id, "REJECTED")}>Decline</button><button className="mg-btn mg-btn-primary" onClick={() => onReviewRefund(refund.id, "APPROVED")}>Approve</button></div></div>)}</Panel> : null}
    <div className="mg-metric-grid"><MetricCard label="Net revenue" value={currency(data.netRevenue)} note={`${currency(data.grossRevenue)} gross · ${currency(data.refundAmount)} refunded`} icon={<CircleDollarSign size={19} />} /><MetricCard label="Orders placed" value={data.orderCount.toLocaleString("en-IN")} note={`Average order ${currency(data.averageOrderValue)}`} icon={<ShoppingBag size={19} />} tone="amber" /><MetricCard label="Items sold" value={data.totalSold.toLocaleString("en-IN")} note={`Peak hour · ${hourLabel}`} icon={<TrendingUp size={19} />} tone="blue" /><MetricCard label="Low stock items" value={data.lowStockCount.toLocaleString("en-IN")} note="8 units or fewer remaining" icon={<Package size={19} />} tone={data.lowStockCount ? "rose" : "green"} /></div>
    <div className="mg-chart-grid"><Panel className="mg-chart-panel"><PanelHeading title="Revenue by day" hint="Net revenue after refunds · INR" action={<StatusPill tone="green">{modeLabel}</StatusPill>} />{data.daily.length ? <div className="mg-chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.daily} margin={{ top: 14, right: 16, left: 0, bottom: 0 }}><defs><linearGradient id="mgRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.2} /><stop offset="95%" stopColor="var(--emerald)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--sage-text)" }} minTickGap={22} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--sage-text)" }} tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} width={48} /><Tooltip formatter={(value) => [currency(Number(value)), "Net revenue"]} labelStyle={{ color: "var(--ink)" }} contentStyle={{ backgroundColor: "var(--white)", borderRadius: 10, border: "1px solid var(--champagne)", boxShadow: "var(--shadow-md)", color: "var(--ink)" }} /><Area type="monotone" dataKey="revenue" stroke="var(--emerald)" strokeWidth={2.5} fill="url(#mgRevenue)" activeDot={{ r: 5, fill: "var(--emerald)", stroke: "var(--white)", strokeWidth: 2 }} /></AreaChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>Choose a date range</strong></div>}</Panel>
      <Panel className="mg-chart-panel"><PanelHeading title="Most sold dishes" hint="Top 10 · net quantity sold" />{data.topItems.length ? <div className="mg-bar-chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.topItems.slice(0, 10)} layout="vertical" margin={{ top: 8, right: 18, left: 4, bottom: 0 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} /><YAxis type="category" dataKey="name" width={126} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--ink)" }} /><Tooltip formatter={(value) => [Number(value), "Units sold"]} contentStyle={{ backgroundColor: "var(--white)", borderRadius: 10, border: "1px solid var(--champagne)", color: "var(--ink)" }} /><Bar dataKey="quantity" fill="var(--champagne)" radius={[0, 6, 6, 0]} barSize={17} /></BarChart></ResponsiveContainer></div> : <div className="mg-empty"><strong>No sales in this period</strong></div>}</Panel></div>
    <div className="mg-stock-grid"><Panel className="mg-chart-panel"><PanelHeading title="Stock levels" hint="Lowest remaining stock · cost used = cost price × net units sold" action={data.lowStockCount ? <StatusPill tone="amber"><AlertTriangle size={12} /> {data.lowStockCount} need attention</StatusPill> : <StatusPill tone="green">Stock healthy</StatusPill>} />{data.stockItems.length ? <div className="mg-stock-chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.stockItems.slice(0, 10)} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} interval={0} angle={-24} textAnchor="end" height={68} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--sage-text)" }} /><Tooltip formatter={(value) => [Number(value), "Units remaining"]} contentStyle={{ backgroundColor: "var(--white)", borderRadius: 10, border: "1px solid var(--champagne)", color: "var(--ink)" }} /><Bar dataKey="remaining" fill="var(--emerald)" radius={[5, 5, 0, 0]} barSize={25} /></BarChart></ResponsiveContainer></div> : null}</Panel>
      <Panel className="mg-refund-panel"><PanelHeading title="Refunds & net sales" hint={`${data.refundCount} units refunded in this range`} /><div className="mg-refund-total"><span>Refunded</span><strong>{currency(data.refundAmount)}</strong><small><ArrowDownRight size={13} /> Deducted from gross revenue</small></div><div className="mg-refund-breakdown"><div><span>Gross revenue</span><strong>{currency(data.grossRevenue)}</strong></div><div className="minus"><span>Refunds</span><strong>− {currency(data.refundAmount)}</strong></div><div className="net"><span>Net revenue</span><strong>{currency(data.netRevenue)}</strong></div></div><div className="mg-refund-tip"><ArrowUpRight size={14} /> Refund a unit from an item row below. Inventory is restored at the same time.</div></Panel></div>
    <Panel className="mg-inventory-panel"><PanelHeading title="Inventory & item performance" hint="Opening stock, sales, refunds, cost used, and current stock." />
      <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Menu item</th><th>Opening</th><th>Sold</th><th>Refunded</th><th>Remaining</th><th>Cost used</th><th>Net revenue</th><th>Stock status</th><th>Action</th></tr></thead><tbody>{data.itemRows.sort((a, b) => a.remaining - b.remaining).map((item) => <tr key={item.id}><td><div className="mg-table-item"><span>{item.emoji}</span><div><strong>{item.name}</strong><small>{item.category}</small></div></div></td><td>{item.openingStock}</td><td>{item.quantity}</td><td>{item.refundCount}<small className="mg-table-sub">{currency(item.refundAmount)}</small></td><td><strong>{item.remaining}</strong></td><td>{currency(item.amountSpent)}</td><td>{currency(item.netRevenue)}</td><td>{item.remaining <= 8 ? <StatusPill tone="amber">Low stock</StatusPill> : <StatusPill tone="green">In stock</StatusPill>}</td><td><button className="mg-refund-action" onClick={() => onRefund(item.id)} disabled={!eligibleRefund(item.id)}>Refund 1 unit</button></td></tr>)}</tbody></table></div>
    </Panel>
    <div className="mg-dashboard-footnote"><span>Revenue = item quantity × sale price. Net revenue subtracts refunds; cancelled orders are excluded.</span><span>Stock alerts show 8 units or fewer.</span></div>
  </div>;
}

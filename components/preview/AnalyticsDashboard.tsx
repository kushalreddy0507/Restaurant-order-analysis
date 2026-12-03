"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Download,
  FileUp,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const categoryOptions = ["All categories", "Italian", "Asian", "American", "Mexican"];
const categoryData = [
  { name: "Italian", value: 36, color: "var(--emerald)" },
  { name: "Asian", value: 27, color: "var(--champagne)" },
  { name: "American", value: 21, color: "var(--sage)" },
  { name: "Mexican", value: 16, color: "var(--rose)"},
];
const popularItems = [
  { rank: "01", name: "Truffle Mushroom Pasta", category: "Italian", units: "1,284", sales: "₹2,18,280", color: "var(--ivory)", initials: "TM" },
  { rank: "02", name: "Crispy Chilli Chicken", category: "Asian", units: "1,106", sales: "₹1,76,960", color: "var(--ivory)", initials: "CC" },
  { rank: "03", name: "Garden Smash Burger", category: "American", units: "982", sales: "₹1,57,120", color: "var(--ivory)", initials: "GS" },
  { rank: "04", name: "Roasted Pumpkin Bowl", category: "Healthy", units: "876", sales: "₹1,40,160", color: "var(--ivory)", initials: "RP" },
];
const hours = [
  { label: "10a", value: 20 }, { label: "11a", value: 42 }, { label: "12p", value: 72 },
  { label: "1p", value: 86 }, { label: "2p", value: 48 }, { label: "3p", value: 31 },
  { label: "4p", value: 24 }, { label: "5p", value: 44 }, { label: "6p", value: 68 },
  { label: "7p", value: 100 }, { label: "8p", value: 92 }, { label: "9p", value: 60 },
];

const money = (value: number) => `₹${new Intl.NumberFormat("en-IN").format(Math.round(value))}`;

export function AnalyticsDashboard() {
  const [range, setRange] = useState("30 days");
  const [category, setCategory] = useState("All categories");

  const trend = useMemo(() => {
    const all = Array.from({ length: 90 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - 89 + index);
      const wave = Math.sin(index * 0.36) * 5400 + Math.cos(index * 0.15) * 2800;
      const weekend = date.getDay() === 0 || date.getDay() === 6 ? 3700 : 0;
      return {
        day: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        revenue: Math.round(28400 + wave + weekend + ((index * 731) % 3300)),
      };
    });
    const days = range === "7 days" ? 7 : range === "90 days" ? 90 : 30;
    const categoryFactor = category === "All categories" ? 1 : 0.31;
    return all.slice(-days).map((item) => ({ ...item, revenue: Math.round(item.revenue * categoryFactor) }));
  }, [range, category]);

  const categoryFactor = category === "All categories" ? 1 : 0.31;
  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const kpis = [
    { label: "Net sales", value: money(482690 * categoryFactor), change: "+12.8%", detail: "vs. previous period", icon: CircleDollarSign, tone: "green" },
    { label: "Orders", value: new Intl.NumberFormat("en-IN").format(Math.round(2486 * categoryFactor)), change: "+8.4%", detail: "vs. previous period", icon: ShoppingBag, tone: "blue" },
    { label: "Average order value", value: money(194), change: "−2.1%", detail: "vs. previous period", icon: CircleDollarSign, tone: "amber" },
    { label: "Items sold", value: new Intl.NumberFormat("en-IN").format(Math.round(8214 * categoryFactor)), change: "+6.5%", detail: "vs. previous period", icon: Utensils, tone: "violet" },
  ];

  function exportReport() {
    const csv = ["date,net_sales", ...trend.map((item) => `${item.day},${item.revenue}`)].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `restaurant-sales-${range.replace(" ", "-")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-sage-text">{todayLabel}</p>
          <h1 className="mt-1 text-[27px] font-semibold tracking-[-0.045em] text-ink sm:text-[32px]">Good morning</h1>
          <p className="mt-1 text-[13px] text-sage-text">Here’s what’s happening at your restaurant.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Filter by category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 appearance-none rounded-xl border border-line bg-cream py-2 pl-3 pr-9 text-xs font-medium text-sage-text outline-none transition focus:border-champagne">
              {categoryOptions.map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-[13px] text-sage-text" />
          </label>
          <label className="relative">
            <span className="sr-only">Date range</span>
            <CalendarDays size={14} className="pointer-events-none absolute left-3 top-[13px] text-sage-text" />
            <select value={range} onChange={(event) => setRange(event.target.value)} className="h-10 appearance-none rounded-xl border border-line bg-cream py-2 pl-9 pr-9 text-xs font-medium text-sage-text outline-none transition focus:border-champagne">
              {["7 days", "30 days", "90 days"].map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-[13px] text-sage-text" />
          </label>
          <button type="button" onClick={exportReport} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald px-3.5 text-xs font-semibold text-ivory shadow-sm shadow-emerald-deep/10 transition hover:bg-emerald-deep">
            <Download size={14} />Export sample CSV
          </button>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Performance summary">
        {kpis.map(({ label, value, change, detail, icon: Icon, tone }) => (
          <article key={label} className="rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-sage-text">{label}</p>
                <p className="mt-2 font-display text-[24px] font-semibold tracking-[-0.04em] text-emerald">{value}</p>
              </div>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone === "green" ? "bg-cream text-sage-text" : tone === "blue" ? "bg-ivory text-sage-text" : tone === "amber" ? "bg-cream text-champagne-ink" : "bg-ivory text-sage-text"}`}>
                <Icon size={17} strokeWidth={1.8} />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[10px]">
              {change.startsWith("−") ? <ArrowDownRight size={13} className="text-rose-ink" /> : <ArrowUpRight size={13} className="text-sage-text" />}
              <span className={change.startsWith("−") ? "font-semibold text-rose-ink" : "font-semibold text-sage-text"}>{change}</span>
              <span className="text-sage-text">{detail}</span>
            </div>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
        <article className="rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-ink">Sales over time</h2>
                <span className="rounded-md bg-ivory px-1.5 py-0.5 text-[9px] font-semibold text-sage-text">NET SALES</span>
              </div>
              <p className="mt-1 text-[11px] text-sage-text">Daily revenue · {range.toLowerCase()}</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-sage-text"><span className="h-2 w-2 rounded-full bg-emerald-light" /> This period</div>
          </div>
          <div className="mt-4 h-[250px] w-full sm:h-[285px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 5, left: -17, bottom: 0 }}>
                <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.2} /><stop offset="95%" stopColor="var(--emerald)" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke="var(--ivory)" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "var(--sage-text)", fontSize: 10 }} interval="preserveStartEnd" minTickGap={28} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--sage-text)", fontSize: 10 }} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} />
                <Tooltip formatter={(value) => [money(Number(value)), "Net sales"]} contentStyle={{ borderRadius: 12, border: "1px solid var(--cream)", boxShadow: "var(--shadow-md)", fontSize: 12 }} />
                <Area type="monotone" dataKey="revenue" stroke="var(--emerald)" strokeWidth={2.5} fill="url(#salesFill)" activeDot={{ r: 4, fill: "var(--sage-text)", stroke: "var(--white)", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-line pt-3 text-[10px]">
            <span className="text-sage-text">Average daily sales</span>
            <span className="font-semibold font-display text-emerald">{money(trend.reduce((sum, item) => sum + item.revenue, 0) / Math.max(trend.length, 1))}</span>
          </div>
        </article>

        <article className="rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Sales by category</h2>
            <p className="mt-1 text-[11px] text-sage-text">How each menu category contributes</p>
          </div>
          <div className="relative mx-auto mt-2 h-[205px] max-w-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={61} outerRadius={83} paddingAngle={4} stroke="none">
                  {categoryData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, "Sales share"]} contentStyle={{ borderRadius: 10, border: "1px solid var(--cream)", fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-1">
              <span className="text-[23px] font-semibold tracking-tight text-ink">4</span>
              <span className="text-[9px] uppercase tracking-[0.12em] text-sage-text">categories</span>
            </div>
          </div>
          <div className="space-y-2 border-t border-line pt-3">
            {categoryData.map((item) => <div key={item.name} className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-2 text-sage-text"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><span className="font-semibold text-sage-text">{item.value}%</span></div>)}
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(330px,1fr)]">
        <article id="menu-performance" className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-[14px] font-semibold text-ink">Popular dishes</h2><p className="mt-1 text-[11px] text-sage-text">Ranked by items sold in the selected period</p></div>
            <Link href="/preview#menu-performance" className="inline-flex items-center gap-1 text-[10px] font-semibold text-sage-text">View all <ArrowRight size={12} /></Link>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[490px] text-left">
              <thead><tr className="border-b border-line text-[9px] font-semibold uppercase tracking-[0.1em] text-sage-text"><th className="pb-2.5 font-semibold">Dish</th><th className="pb-2.5 font-semibold">Category</th><th className="pb-2.5 text-right font-semibold">Units sold</th><th className="pb-2.5 text-right font-semibold">Sales</th></tr></thead>
              <tbody>
                {popularItems.map((item) => <tr key={item.rank} className="border-b border-line last:border-0">
                  <td className="py-3"><div className="flex items-center gap-2.5"><span className="w-4 text-[9px] font-semibold text-sage-text">{item.rank}</span><span className="grid h-8 w-8 place-items-center rounded-lg text-[9px] font-bold text-sage-text" style={{ background: item.color }}>{item.initials}</span><span className="whitespace-nowrap text-[11px] font-semibold text-emerald">{item.name}</span></div></td>
                  <td className="py-3 text-[10px] text-sage-text">{item.category}</td><td className="py-3 text-right text-[11px] font-medium text-sage-text">{item.units}</td><td className="py-3 text-right text-[11px] font-semibold text-sage-text">{item.sales}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </article>

        <article className="rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
          <div className="flex items-start justify-between">
            <div><h2 className="text-[14px] font-semibold text-ink">Peak ordering hours</h2><p className="mt-1 text-[11px] text-sage-text">Order volume by hour of day</p></div>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ivory text-sage-text"><Clock3 size={16} /></span>
          </div>
          <div className="mt-5 flex h-[136px] items-end gap-1.5 sm:gap-2">
            {hours.map((hour) => <div key={hour.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className="relative flex w-full flex-1 items-end"><div title={`${hour.value}% of peak`} className={`w-full rounded-t-md transition-all ${hour.value >= 90 ? "bg-emerald-light" : hour.value >= 65 ? "bg-champagne-light" : "bg-cream group-hover:bg-grey-soft"}`} style={{ height: `${hour.value}%` }} /></div>
              <span className="text-[8px] text-sage-text">{hour.label}</span>
            </div>)}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-ivory px-3 py-2.5">
            <span className="text-[10px] text-sage-text">Busiest window</span><span className="text-[10px] font-semibold text-sage-text">7:00 – 8:00 pm</span>
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(330px,1fr)]">
        <article id="orders" className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-md sm:p-5">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-[14px] font-semibold text-ink">Recent orders</h2><p className="mt-1 text-[11px] text-sage-text">A quick look at the latest activity</p></div><span className="rounded-lg bg-ivory px-2 py-1 text-[9px] font-semibold text-sage-text">SAMPLE</span></div>
          <div className="mt-4 space-y-3">
            {[
              { id: "#10482", time: "12:42 pm", items: "3 items", total: "₹1,240", state: "Completed" },
              { id: "#10481", time: "12:38 pm", items: "2 items", total: "₹860", state: "Preparing" },
              { id: "#10480", time: "12:31 pm", items: "5 items", total: "₹2,180", state: "Completed" },
            ].map((order) => <div key={order.id} className="flex items-center justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0"><div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-ivory text-sage-text"><ShoppingBag size={15} /></span><span><span className="block text-[11px] font-semibold text-sage-text">{order.id}<span className="ml-2 font-normal text-sage-text">{order.time}</span></span><span className="mt-0.5 block text-[9px] text-sage-text">{order.items}</span></span></div><div className="text-right"><span className="block text-[11px] font-semibold text-sage-text">{order.total}</span><span className={`mt-0.5 block text-[9px] ${order.state === "Completed" ? "text-sage-text" : "text-champagne-ink"}`}>{order.state}</span></div></div>)}
          </div>
        </article>

        <article id="reports" className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-line bg-gradient-to-br from-cream to-ivory p-5">
          <div><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-sage-text shadow-sm"><FileUp size={17} /></span><h2 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-emerald">Bring your sales data together</h2><p className="mt-1.5 max-w-sm text-[11px] leading-relaxed text-sage-text">Import a spreadsheet to explore your own sales, popular dishes, and busy periods.</p></div>
          <Link href="/preview/imports" className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-emerald px-3.5 py-2.5 text-[11px] font-semibold text-ivory transition hover:bg-emerald-light">Open import center <ArrowRight size={13} /></Link>
        </article>
      </section>
      <div id="help" className="pb-2 text-center text-[9px] text-sage-text">Preview figures are illustrative · Restaurant Order Analysis</div>
    </div>
  );
}

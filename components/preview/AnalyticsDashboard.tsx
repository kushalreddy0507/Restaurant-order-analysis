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
  { name: "Italian", value: 36, color: "#3d8060" },
  { name: "Asian", value: 27, color: "#8caa79" },
  { name: "American", value: 21, color: "#d0b773" },
  { name: "Mexican", value: 16, color: "#d88d65" },
];
const popularItems = [
  { rank: "01", name: "Truffle Mushroom Pasta", category: "Italian", units: "1,284", sales: "₹2,18,280", color: "#e8eee8", initials: "TM" },
  { rank: "02", name: "Crispy Chilli Chicken", category: "Asian", units: "1,106", sales: "₹1,76,960", color: "#f4eadf", initials: "CC" },
  { rank: "03", name: "Garden Smash Burger", category: "American", units: "982", sales: "₹1,57,120", color: "#f4eee0", initials: "GS" },
  { rank: "04", name: "Roasted Pumpkin Bowl", category: "Healthy", units: "876", sales: "₹1,40,160", color: "#e8ecef", initials: "RP" },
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
          <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#64816e]">{todayLabel}</p>
          <h1 className="mt-1 text-[27px] font-semibold tracking-[-0.045em] text-[#1c2922] sm:text-[32px]">Good morning</h1>
          <p className="mt-1 text-[13px] text-[#7b8780]">Here’s what’s happening at your restaurant.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Filter by category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 appearance-none rounded-xl border border-[#e2e9e3] bg-white py-2 pl-3 pr-9 text-xs font-medium text-[#536057] outline-none transition focus:border-[#74a586]">
              {categoryOptions.map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-[13px] text-[#7e8c82]" />
          </label>
          <label className="relative">
            <span className="sr-only">Date range</span>
            <CalendarDays size={14} className="pointer-events-none absolute left-3 top-[13px] text-[#7e8c82]" />
            <select value={range} onChange={(event) => setRange(event.target.value)} className="h-10 appearance-none rounded-xl border border-[#e2e9e3] bg-white py-2 pl-9 pr-9 text-xs font-medium text-[#536057] outline-none transition focus:border-[#74a586]">
              {["7 days", "30 days", "90 days"].map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-[13px] text-[#7e8c82]" />
          </label>
          <button type="button" onClick={exportReport} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1c4c39] px-3.5 text-xs font-semibold text-white shadow-sm shadow-[#17422f]/10 transition hover:bg-[#163d2e]">
            <Download size={14} />Export sample CSV
          </button>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Performance summary">
        {kpis.map(({ label, value, change, detail, icon: Icon, tone }) => (
          <article key={label} className="rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-[#839087]">{label}</p>
                <p className="mt-2 text-[24px] font-semibold tracking-[-0.04em] text-[#23312a]">{value}</p>
              </div>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone === "green" ? "bg-[#e8f3eb] text-[#397252]" : tone === "blue" ? "bg-[#edf2f5] text-[#587a8c]" : tone === "amber" ? "bg-[#f6f1e5] text-[#a7833f]" : "bg-[#f0edf5] text-[#7b6b94]"}`}>
                <Icon size={17} strokeWidth={1.8} />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[10px]">
              {change.startsWith("−") ? <ArrowDownRight size={13} className="text-[#bd7355]" /> : <ArrowUpRight size={13} className="text-[#428260]" />}
              <span className={change.startsWith("−") ? "font-semibold text-[#bd7355]" : "font-semibold text-[#428260]"}>{change}</span>
              <span className="text-[#9aa49d]">{detail}</span>
            </div>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
        <article className="rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-[#26352c]">Sales over time</h2>
                <span className="rounded-md bg-[#eff5f0] px-1.5 py-0.5 text-[9px] font-semibold text-[#477357]">NET SALES</span>
              </div>
              <p className="mt-1 text-[11px] text-[#8a958e]">Daily revenue · {range.toLowerCase()}</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-[#7d8981]"><span className="h-2 w-2 rounded-full bg-[#528967]" /> This period</div>
          </div>
          <div className="mt-4 h-[250px] w-full sm:h-[285px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 5, left: -17, bottom: 0 }}>
                <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5c9870" stopOpacity={0.2} /><stop offset="95%" stopColor="#5c9870" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke="#eef2ee" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#9aa49d", fontSize: 10 }} interval="preserveStartEnd" minTickGap={28} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "#9aa49d", fontSize: 10 }} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} />
                <Tooltip formatter={(value) => [money(Number(value)), "Net sales"]} contentStyle={{ borderRadius: 12, border: "1px solid #e6ece6", boxShadow: "0 10px 30px rgba(30,50,38,.08)", fontSize: 12 }} />
                <Area type="monotone" dataKey="revenue" stroke="#528967" strokeWidth={2.5} fill="url(#salesFill)" activeDot={{ r: 4, fill: "#376e4d", stroke: "white", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-[#f0f3f0] pt-3 text-[10px]">
            <span className="text-[#8d9891]">Average daily sales</span>
            <span className="font-semibold text-[#3d664a]">{money(trend.reduce((sum, item) => sum + item.revenue, 0) / Math.max(trend.length, 1))}</span>
          </div>
        </article>

        <article className="rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#26352c]">Sales by category</h2>
            <p className="mt-1 text-[11px] text-[#8a958e]">How each menu category contributes</p>
          </div>
          <div className="relative mx-auto mt-2 h-[205px] max-w-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={61} outerRadius={83} paddingAngle={4} stroke="none">
                  {categoryData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(value) => [`${value}%`, "Sales share"]} contentStyle={{ borderRadius: 10, border: "1px solid #e6ece6", fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-1">
              <span className="text-[23px] font-semibold tracking-tight text-[#26352c]">4</span>
              <span className="text-[9px] uppercase tracking-[0.12em] text-[#99a39c]">categories</span>
            </div>
          </div>
          <div className="space-y-2 border-t border-[#f0f3f0] pt-3">
            {categoryData.map((item) => <div key={item.name} className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-2 text-[#69776e]"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><span className="font-semibold text-[#45534a]">{item.value}%</span></div>)}
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(330px,1fr)]">
        <article id="menu-performance" className="scroll-mt-24 rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-[14px] font-semibold text-[#26352c]">Popular dishes</h2><p className="mt-1 text-[11px] text-[#8a958e]">Ranked by items sold in the selected period</p></div>
            <Link href="/preview#menu-performance" className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#4d805e]">View all <ArrowRight size={12} /></Link>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[490px] text-left">
              <thead><tr className="border-b border-[#edf1ed] text-[9px] font-semibold uppercase tracking-[0.1em] text-[#98a29b]"><th className="pb-2.5 font-semibold">Dish</th><th className="pb-2.5 font-semibold">Category</th><th className="pb-2.5 text-right font-semibold">Units sold</th><th className="pb-2.5 text-right font-semibold">Sales</th></tr></thead>
              <tbody>
                {popularItems.map((item) => <tr key={item.rank} className="border-b border-[#f2f4f2] last:border-0">
                  <td className="py-3"><div className="flex items-center gap-2.5"><span className="w-4 text-[9px] font-semibold text-[#a7b0a9]">{item.rank}</span><span className="grid h-8 w-8 place-items-center rounded-lg text-[9px] font-bold text-[#59665d]" style={{ background: item.color }}>{item.initials}</span><span className="whitespace-nowrap text-[11px] font-semibold text-[#39473e]">{item.name}</span></div></td>
                  <td className="py-3 text-[10px] text-[#839087]">{item.category}</td><td className="py-3 text-right text-[11px] font-medium text-[#536057]">{item.units}</td><td className="py-3 text-right text-[11px] font-semibold text-[#3f5b48]">{item.sales}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </article>

        <article className="rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
          <div className="flex items-start justify-between">
            <div><h2 className="text-[14px] font-semibold text-[#26352c]">Peak ordering hours</h2><p className="mt-1 text-[11px] text-[#8a958e]">Order volume by hour of day</p></div>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f1f4ef] text-[#6f896c]"><Clock3 size={16} /></span>
          </div>
          <div className="mt-5 flex h-[136px] items-end gap-1.5 sm:gap-2">
            {hours.map((hour) => <div key={hour.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className="relative flex w-full flex-1 items-end"><div title={`${hour.value}% of peak`} className={`w-full rounded-t-md transition-all ${hour.value >= 90 ? "bg-[#3b7956]" : hour.value >= 65 ? "bg-[#84a985]" : "bg-[#dfe9df] group-hover:bg-[#c8ddcb]"}`} style={{ height: `${hour.value}%` }} /></div>
              <span className="text-[8px] text-[#9aa49d]">{hour.label}</span>
            </div>)}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#f3f7f2] px-3 py-2.5">
            <span className="text-[10px] text-[#718078]">Busiest window</span><span className="text-[10px] font-semibold text-[#3c6d4c]">7:00 – 8:00 pm</span>
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(330px,1fr)]">
        <article id="orders" className="scroll-mt-24 rounded-2xl border border-[#e8ede8] bg-white p-4 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-5">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-[14px] font-semibold text-[#26352c]">Recent orders</h2><p className="mt-1 text-[11px] text-[#8a958e]">A quick look at the latest activity</p></div><span className="rounded-lg bg-[#f3f6f3] px-2 py-1 text-[9px] font-semibold text-[#728078]">SAMPLE</span></div>
          <div className="mt-4 space-y-3">
            {[
              { id: "#10482", time: "12:42 pm", items: "3 items", total: "₹1,240", state: "Completed" },
              { id: "#10481", time: "12:38 pm", items: "2 items", total: "₹860", state: "Preparing" },
              { id: "#10480", time: "12:31 pm", items: "5 items", total: "₹2,180", state: "Completed" },
            ].map((order) => <div key={order.id} className="flex items-center justify-between gap-3 border-b border-[#f0f3f0] pb-3 last:border-0 last:pb-0"><div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f4f6f3] text-[#6e8172]"><ShoppingBag size={15} /></span><span><span className="block text-[11px] font-semibold text-[#47554b]">{order.id}<span className="ml-2 font-normal text-[#99a39b]">{order.time}</span></span><span className="mt-0.5 block text-[9px] text-[#9aa49d]">{order.items}</span></span></div><div className="text-right"><span className="block text-[11px] font-semibold text-[#435449]">{order.total}</span><span className={`mt-0.5 block text-[9px] ${order.state === "Completed" ? "text-[#4d8a63]" : "text-[#b58b4d]"}`}>{order.state}</span></div></div>)}
          </div>
        </article>

        <article id="reports" className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-[#dce9df] bg-gradient-to-br from-[#f3f8f3] to-[#e9f2eb] p-5">
          <div><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#4c8060] shadow-sm"><FileUp size={17} /></span><h2 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-[#294334]">Bring your sales data together</h2><p className="mt-1.5 max-w-sm text-[11px] leading-relaxed text-[#718578]">Import a spreadsheet to explore your own sales, popular dishes, and busy periods.</p></div>
          <Link href="/preview/imports" className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-[#25563e] px-3.5 py-2.5 text-[11px] font-semibold text-white transition hover:bg-[#1b4531]">Open import center <ArrowRight size={13} /></Link>
        </article>
      </section>
      <div id="help" className="pb-2 text-center text-[9px] text-[#a0aaa3]">Preview figures are illustrative · Restaurant Order Analysis</div>
    </div>
  );
}

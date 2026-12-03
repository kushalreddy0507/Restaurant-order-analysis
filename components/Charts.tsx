"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type {
  CategorySlice,
  HeatCell,
  MenuRow,
  TrendPoint,
  TypeSlice,
} from "@/lib/analytics";
import { formatMoney } from "@/lib/format";

export const PALETTE = ["var(--emerald)", "var(--champagne)", "var(--sage)", "var(--rose)"];

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

const axisStyle = {
  fontSize: 11,
  fill: "var(--sage-text)",
};

function TooltipBox({
  rows,
}: {
  rows: { label: string; value: string; color?: string }[];
}) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 shadow-lg">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-xs">
          {r.color ? (
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: r.color }}
            />
          ) : null}
          <span className="text-sage-text">{r.label}</span>
          <span className="ml-auto pl-3 font-semibold text-ink">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function RevenueChart({ data }: { data: TrendPoint[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[260px]" />;

  const compact =
    data.length > 60
      ? { month: "short" as const }
      : { month: "short" as const, day: "numeric" as const };

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--champagne)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--champagne)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ivory)" />
        <XAxis
          dataKey="date"
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tickFormatter={(v: string) =>
            new Date(`${v}T00:00:00`).toLocaleDateString("en-US", compact)
          }
        />
        <YAxis
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
        />
        <Tooltip
          cursor={{ stroke: "var(--ivory)", strokeWidth: 1 }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as TrendPoint;
            return (
              <TooltipBox
                rows={[
                  {
                    label: new Date(`${label}T00:00:00`).toLocaleDateString(
                      "en-US",
                      { weekday: "short", month: "short", day: "numeric" }
                    ),
                    value: "",
                  },
                  { label: "Revenue", value: formatMoney(p.revenue), color: "var(--emerald)" },
                  { label: "Orders", value: String(p.orders) },
                ]}
              />
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="var(--emerald)"
          strokeWidth={2}
          fill="url(#rev)"
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--ivory)" }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data }: { data: CategorySlice[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[200px]" />;

  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie
          data={data}
          dataKey="revenue"
          nameKey="category"
          innerRadius={56}
          outerRadius={82}
          paddingAngle={2}
          stroke="none"
        >
          {data.map((entry, i) => (
            <Cell key={entry.category} fill={PALETTE[i % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as CategorySlice;
            return (
              <TooltipBox
                rows={[
                  { label: p.category, value: formatMoney(p.revenue) },
                  { label: "Share", value: `${p.share.toFixed(1)}%` },
                ]}
              />
            );
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function HourlyBars({ data }: { data: HeatCell[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[220px]" />;

  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    orders: data
      .filter((d) => Number(d.hour) === hour)
      .reduce((s, d) => s + Number(d.orders), 0),
  })).filter((d) => d.orders > 0);

  const max = Math.max(...byHour.map((d) => d.orders), 1);
  const peak = Math.max(...byHour.map((d) => d.orders), 0);

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={byHour} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ivory)" />
        <XAxis dataKey="hour" tick={axisStyle} tickLine={false} axisLine={false} />
        <YAxis tick={axisStyle} tickLine={false} axisLine={false} width={40} />
        <Tooltip
          cursor={{ fill: "var(--ivory)" }}
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            return (
              <TooltipBox
                rows={[{ label: String(label), value: `${payload[0].value} orders` }]}
              />
            );
          }}
        />
        <Bar dataKey="orders" radius={[4, 4, 0, 0]}>
          {byHour.map((d) => (
            <Cell
              key={d.hour}
              fill={d.orders === peak ? "var(--champagne)" : "var(--champagne)"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TypeBars({ data }: { data: TypeSlice[] }) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[140px]" />;

  const rows = data.map((d) => ({
    name:
      d.type === "DINE_IN" ? "Dine in" : d.type === "TAKEAWAY" ? "Takeaway" : "Delivery",
    revenue: d.revenue,
    share: d.share,
  }));

  return (
    <ResponsiveContainer width="100%" height={140}>
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 16 }}>
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="name"
          width={70}
          tick={{ ...axisStyle, fontSize: 12 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          cursor={{ fill: "var(--ivory)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { name: string; revenue: number; share: number };
            return (
              <TooltipBox
                rows={[
                  { label: p.name, value: formatMoney(p.revenue) },
                  { label: "Share", value: `${p.share.toFixed(1)}%` },
                ]}
              />
            );
          }}
        />
        <Bar dataKey="revenue" fill="var(--emerald)" radius={[0, 5, 5, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MenuScatter({
  data,
  avgMix,
  avgMargin,
}: {
  data: MenuRow[];
  avgMix: number;
  avgMargin: number;
}) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-[340px]" />;

  const color: Record<MenuRow["quadrant"], string> = {
    Star: "var(--emerald)",
    Plowhorse: "var(--champagne)",
    Puzzle: "var(--sage)",
    Dog: "var(--rose)",
  };

  return (
    <ResponsiveContainer width="100%" height={340}>
      <ScatterChart margin={{ top: 12, right: 18, bottom: 18, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--ivory)" />
        <XAxis
          type="number"
          dataKey="mixPct"
          name="Menu mix"
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          unit="%"
          domain={[0, "dataMax + 2"]}
        />
        <YAxis
          type="number"
          dataKey="marginPct"
          name="Margin"
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          unit="%"
          domain={[0, 100]}
          width={44}
        />
        <ZAxis type="number" dataKey="revenue" range={[50, 380]} />
        <ReferenceLine
          x={avgMix}
          stroke="var(--ivory)"
          strokeDasharray="4 4"
          label={{ value: "avg mix", position: "insideTopRight", fill: "var(--sage-text)", fontSize: 10 }}
        />
        <ReferenceLine
          y={avgMargin}
          stroke="var(--ivory)"
          strokeDasharray="4 4"
          label={{ value: "avg margin", position: "insideBottomLeft", fill: "var(--sage-text)", fontSize: 10 }}
        />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as MenuRow;
            return (
              <TooltipBox
                rows={[
                  { label: p.name, value: p.quadrant },
                  { label: "Units sold", value: String(p.quantity) },
                  { label: "Menu mix", value: `${p.mixPct.toFixed(1)}%` },
                  { label: "Margin", value: `${p.marginPct.toFixed(1)}%` },
                  { label: "Revenue", value: formatMoney(p.revenue), color: color[p.quadrant] },
                ]}
              />
            );
          }}
        />
        <Scatter data={data} fillOpacity={0.85}>
          {data.map((d) => (
            <Cell key={d.id} fill={color[d.quadrant]} />
          ))}
        </Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

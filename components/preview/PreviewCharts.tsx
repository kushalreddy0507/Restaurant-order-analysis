"use client";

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

const money = (value: number) =>
  `₹${new Intl.NumberFormat("en-IN").format(Math.round(value))}`;

type TrendPoint = { day: string; revenue: number };
type CategorySlice = { name: string; value: number; color: string };

export function SalesTrendChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 5, left: -17, bottom: 0 }}>
        <defs>
          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.2} />
            <stop offset="95%" stopColor="var(--emerald)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--ivory)" vertical={false} />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--sage-text)", fontSize: 10 }}
          interval="preserveStartEnd"
          minTickGap={28}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--sage-text)", fontSize: 10 }}
          tickFormatter={(value) => `₹${Math.round(value / 1000)}k`}
        />
        <Tooltip
          formatter={(value) => [money(Number(value)), "Net sales"]}
          contentStyle={{
            borderRadius: 12,
            border: "1px solid var(--cream)",
            boxShadow: "var(--shadow-md)",
            fontSize: 12,
          }}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="var(--emerald)"
          strokeWidth={2.5}
          fill="url(#salesFill)"
          activeDot={{ r: 4, fill: "var(--sage-text)", stroke: "var(--white)", strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryShareChart({ data }: { data: CategorySlice[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={61}
          outerRadius={83}
          paddingAngle={4}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value) => [`${value}%`, "Sales share"]}
          contentStyle={{ borderRadius: 10, border: "1px solid var(--cream)", fontSize: 11 }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

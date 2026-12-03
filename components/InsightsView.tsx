"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Sparkles, TrendingUp, Lightbulb } from "lucide-react";
import type { Analytics, MenuRow } from "@/lib/analytics";
import { formatMoney } from "@/lib/format";
import { Badge, Card, EmptyState, SectionHeader, Spinner } from "./ui";
import { PeriodPicker } from "./PeriodPicker";
import { MenuScatter } from "./Charts";

const QUADRANTS: {
  key: MenuRow["quadrant"];
  title: string;
  emoji: string;
  tone: "orange" | "amber" | "blue" | "gray";
  advice: string;
}[] = [
  {
    key: "Star",
    title: "Stars",
    emoji: "⭐",
    tone: "orange",
    advice: "Popular and profitable — feature them, protect the recipe.",
  },
  {
    key: "Plowhorse",
    title: "Plowhorses",
    emoji: "🐴",
    tone: "amber",
    advice: "Sell well but thin margin — reprice or cut portion cost.",
  },
  {
    key: "Puzzle",
    title: "Puzzles",
    emoji: "🧩",
    tone: "blue",
    advice: "Profitable but overlooked — reposition, upsell, rename.",
  },
  {
    key: "Dog",
    title: "Dogs",
    emoji: "🐕",
    tone: "gray",
    advice: "Weak on both axes — remove or redesign.",
  },
];

export function InsightsView() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/analytics?days=${d}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      setData(await res.json());
    } catch {
      setError("Could not load menu performance data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  const avg = useMemo(() => {
    const rows = data?.menuMatrix ?? [];
    if (rows.length === 0) return { mix: 0, margin: 0 };
    return {
      mix: 100 / rows.length,
      margin: rows.reduce((s, r) => s + r.marginPct, 0) / rows.length,
    };
  }, [data]);

  const rows = useMemo(
    () => [...(data?.menuMatrix ?? [])].sort((a, b) => b.revenue - a.revenue),
    [data]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Menu insights</h1>
          <p className="text-sm text-gray-500">
            Menu engineering — popularity against profitability.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodPicker value={days} onChange={(d) => setDays(d)} />
          <button
            className="btn btn-ghost"
            onClick={() => load(days)}
            disabled={loading}
            title="Refresh"
          >
            {loading ? <Spinner /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {error ? <Card className="p-6 text-sm text-red-700">{error}</Card> : null}

      {!data && loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Card key={i} className="h-24 skeleton" />
            ))}
          </div>
          <Card className="h-[380px] skeleton" />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {QUADRANTS.map((q) => {
              const count = data.quadrantCounts[q.key] ?? 0;
              return (
                <Card key={q.key} className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      {q.title}
                    </p>
                    <span className="text-lg">{q.emoji}</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{count}</p>
                  <p className="mt-1 text-[11px] leading-snug text-gray-400">
                    {q.advice}
                  </p>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Card>
              <SectionHeader
                title="Menu engineering matrix"
                subtitle="Item popularity (menu mix %) vs item margin %. Bubble size = revenue."
              />
              <div className="px-2 pb-3">
                <MenuScatter data={data.menuMatrix} avgMix={avg.mix} avgMargin={avg.margin} />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border)] px-5 py-2.5 text-[11px] text-gray-500">
                <span>
                  Avg. mix <strong className="text-gray-700">{avg.mix.toFixed(1)}%</strong>
                </span>
                <span>
                  Avg. margin{" "}
                  <strong className="text-gray-700">{avg.margin.toFixed(1)}%</strong>
                </span>
                <span className="ml-auto text-gray-400">
                  Quadrant = above/below both averages
                </span>
              </div>
            </Card>

            <Card>
              <SectionHeader
                title="What to do next"
                subtitle="Based on this period's sales"
              />
              <div className="space-y-2.5 px-5 pb-4 text-xs">
                {QUADRANTS.map((q) => {
                  const items = rows.filter((r) => r.quadrant === q.key);
                  return (
                    <div key={q.key} className="rounded-lg border border-[var(--border)] p-2.5">
                      <div className="flex items-center gap-1.5">
                        <span>{q.emoji}</span>
                        <p className="font-semibold text-gray-800">{q.title}</p>
                        <Badge tone={q.tone}>{items.length}</Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-gray-500">
                        {items.length > 0
                          ? items
                              .slice(0, 3)
                              .map((i) => i.name)
                              .join(", ")
                          : "No items in this quadrant."}
                      </p>
                    </div>
                  );
                })}
                <div className="flex gap-2 rounded-lg bg-orange-50 p-2.5 text-[11px] text-orange-900">
                  <Lightbulb size={14} className="mt-0.5 shrink-0" />
                  <span>
                    Focus first on <strong>Puzzles</strong>: they already earn well,
                    so a small nudge in visibility moves profit fastest.
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <SectionHeader
              title="Item performance"
              subtitle={`${rows.length} items sold in the last ${days} days`}
              right={
                <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                  <TrendingUp size={13} /> sorted by revenue
                </span>
              }
            />
            {rows.length === 0 ? (
              <EmptyState
                title="No sales in this period"
                hint="Try a longer date range or record some orders."
                icon={<Sparkles size={22} />}
              />
            ) : (
              <div className="max-h-[520px] overflow-auto scroll-thin">
                <table className="table">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th>Item</th>
                      <th>Category</th>
                      <th className="text-right">Units</th>
                      <th className="text-right">Menu mix</th>
                      <th className="text-right">Margin</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Profit</th>
                      <th>Quadrant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const q = QUADRANTS.find((x) => x.key === r.quadrant)!;
                      return (
                        <tr key={r.id}>
                          <td className="font-medium">{r.name}</td>
                          <td className="text-gray-500">{r.category}</td>
                          <td className="text-right tabular-nums">{r.quantity}</td>
                          <td className="text-right tabular-nums text-gray-600">
                            {r.mixPct.toFixed(1)}%
                          </td>
                          <td className="text-right tabular-nums text-gray-600">
                            {r.marginPct.toFixed(1)}%
                          </td>
                          <td className="text-right tabular-nums font-medium">
                            {formatMoney(r.revenue)}
                          </td>
                          <td className="text-right tabular-nums text-gray-600">
                            {formatMoney(r.profit)}
                          </td>
                          <td>
                            <Badge tone={q.tone}>
                              {q.emoji} {r.quadrant}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}

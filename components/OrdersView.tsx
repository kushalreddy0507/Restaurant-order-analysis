"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Plus,
  Minus,
  Search,
  ReceiptText,
  X,
  Trash2,
  AlertTriangle,
  ShoppingCart,
} from "lucide-react";
import { Badge, Card, EmptyState, Spinner, STATUS_TONE, TYPE_LABEL } from "./ui";
import { formatDateTime, formatMoney } from "@/lib/format";

type Order = {
  id: string;
  orderNumber: number;
  type: string;
  status: string;
  customerName: string | null;
  tableLabel: string | null;
  createdAt: string;
  total: number;
  itemCount: number;
  items: { id: string; name: string; quantity: number; unitPrice: number }[];
};

type MenuItem = {
  id: string;
  name: string;
  price: string | number;
  isActive: boolean;
  category: { name: string };
};

type Table = { id: string; label: string; capacity: number };

type CartLine = { id: string; name: string; price: number; qty: number };

const STATUSES = ["PENDING", "PREPARING", "SERVED", "COMPLETED", "CANCELLED"];
const TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;

export function OrdersView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [orderType, setOrderType] = useState<(typeof TYPES)[number]>("DINE_IN");
  const [tableId, setTableId] = useState("");
  const [customer, setCustomer] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pickerSearch, setPickerSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (type) params.set("type", type);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/orders?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("orders");
      const data = await res.json();
      setOrders(data.orders ?? []);
    } catch {
      setError("Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, [status, type, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    (async () => {
      const [m, t] = await Promise.all([
        fetch("/api/menu-items", { cache: "no-store" }),
        fetch("/api/tables", { cache: "no-store" }),
      ]);
      if (m.ok) {
        const d = await m.json();
        setMenu((d.items ?? []).filter((i: MenuItem) => i.isActive));
      }
      if (t.ok) {
        const d = await t.json();
        setTables(d.tables ?? []);
      }
    })();
  }, []);

  const pickerItems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return menu.filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.category.name.toLowerCase().includes(q)
    );
  }, [menu, pickerSearch]);

  const cartTotal = cart.reduce((s, l) => s + l.price * l.qty, 0);

  function addToCart(item: MenuItem) {
    setCart((prev) => {
      const existing = prev.find((l) => l.id === item.id);
      if (existing) {
        return prev.map((l) =>
          l.id === item.id ? { ...l, qty: Math.min(l.qty + 1, 50) } : l
        );
      }
      return [...prev, { id: item.id, name: item.name, price: Number(item.price), qty: 1 }];
    });
  }

  function setQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.id === id ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0)
    );
  }

  function resetForm() {
    setOrderType("DINE_IN");
    setTableId("");
    setCustomer("");
    setCart([]);
    setPickerSearch("");
    setFormError(null);
  }

  async function createOrder(e: FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      setFormError("Add at least one item to the order.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: orderType,
          tableId: orderType === "DINE_IN" && tableId ? tableId : null,
          customerName: customer,
          status: "COMPLETED",
          items: cart.map((l) => ({ menuItemId: l.id, quantity: l.qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error ?? "Could not create the order.");
        return;
      }
      setBanner(`Order #${data.order.orderNumber} recorded — ${formatMoney(data.order.total)}`);
      setTimeout(() => setBanner(null), 4000);
      setOpen(false);
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(order: Order, next: string) {
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Orders</h1>
          <p className="text-sm text-gray-500">
            Record new orders and follow their lifecycle.
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            resetForm();
            setOpen(true);
          }}
        >
          <Plus size={15} /> New order
        </button>
      </div>

      {banner ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {banner}
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              className="input pl-9"
              placeholder="Search by order # or customer…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <select
            className="select w-auto"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">All channels</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 skeleton" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 text-sm text-red-700">{error}</div>
        ) : orders.length === 0 ? (
          <EmptyState
            title="No orders match these filters"
            hint="Clear the filters or record a new order."
            icon={<ReceiptText size={22} />}
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Channel</th>
                  <th>Items</th>
                  <th>Table / customer</th>
                  <th>Placed</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="font-medium tabular-nums">#{o.orderNumber}</td>
                    <td className="text-gray-600">{TYPE_LABEL[o.type] ?? o.type}</td>
                    <td className="max-w-[280px]">
                      <p className="truncate text-gray-700">
                        {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </p>
                      <p className="text-xs text-gray-400">{o.itemCount} items</p>
                    </td>
                    <td className="text-gray-600">
                      {o.tableLabel ?? o.customerName ?? "—"}
                    </td>
                    <td className="whitespace-nowrap text-gray-500">
                      {formatDateTime(o.createdAt)}
                    </td>
                    <td>
                      {o.status === "CANCELLED" || o.status === "COMPLETED" ? (
                        <Badge tone={STATUS_TONE[o.status]}>
                          {o.status.toLowerCase()}
                        </Badge>
                      ) : (
                        <select
                          className="rounded-lg border border-[var(--border)] bg-white px-2 py-1 text-xs font-medium text-gray-700"
                          value={o.status}
                          onChange={(e) => changeStatus(o, e.target.value)}
                        >
                          {["PENDING", "PREPARING", "SERVED", "COMPLETED", "CANCELLED"].map(
                            (s) => (
                              <option key={s} value={s}>
                                {s.charAt(0) + s.slice(1).toLowerCase()}
                              </option>
                            )
                          )}
                        </select>
                      )}
                    </td>
                    <td className="text-right font-medium tabular-nums">
                      {formatMoney(o.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <ShoppingCart size={15} /> New order
              </h3>
              <button
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={createOrder} className="grid gap-5 p-5 md:grid-cols-[1.1fr_1fr]">
              <div className="space-y-3">
                <div>
                  <label className="label">Order channel</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setOrderType(t)}
                        className={
                          orderType === t
                            ? "rounded-lg bg-[#0f1419] px-2 py-2 text-xs font-semibold text-white"
                            : "rounded-lg border border-[var(--border)] px-2 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                        }
                      >
                        {TYPE_LABEL[t]}
                      </button>
                    ))}
                  </div>
                </div>

                {orderType === "DINE_IN" ? (
                  <div>
                    <label className="label">Table</label>
                    <select
                      className="select"
                      value={tableId}
                      onChange={(e) => setTableId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {tables.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label} · seats {t.capacity}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="label">Customer name (optional)</label>
                    <input
                      className="input"
                      value={customer}
                      onChange={(e) => setCustomer(e.target.value)}
                      placeholder="Walk-in"
                    />
                  </div>
                )}

                <div>
                  <label className="label">Add items</label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      className="input pl-9"
                      placeholder="Search the menu…"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                    />
                  </div>
                  <div className="mt-2 max-h-52 space-y-1 overflow-y-auto scroll-thin rounded-lg border border-[var(--border)] p-1.5">
                    {pickerItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addToCart(item)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-orange-50"
                      >
                        <span className="font-medium text-gray-800">{item.name}</span>
                        <span className="text-gray-400">{item.category.name}</span>
                        <span className="ml-auto tabular-nums text-gray-600">
                          {formatMoney(Number(item.price))}
                        </span>
                        <Plus size={13} className="text-[#ea580c]" />
                      </button>
                    ))}
                    {pickerItems.length === 0 ? (
                      <p className="px-2 py-4 text-center text-xs text-gray-400">
                        No active items match.
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-col rounded-xl border border-[var(--border)] bg-gray-50/60">
                <div className="flex-1 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Order lines
                    </p>
                    {cart.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setCart([])}
                        className="text-xs text-gray-400 hover:text-red-600"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>

                  {cart.length === 0 ? (
                    <div className="py-10 text-center text-xs text-gray-400">
                      Pick items from the menu to build the order.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {cart.map((line) => (
                        <div
                          key={line.id}
                          className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 shadow-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium">{line.name}</p>
                            <p className="text-[11px] text-gray-400">
                              {formatMoney(line.price)} each
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setQty(line.id, -1)}
                              className="grid h-6 w-6 place-items-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50"
                            >
                              <Minus size={12} />
                            </button>
                            <span className="w-6 text-center text-xs font-semibold tabular-nums">
                              {line.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => setQty(line.id, 1)}
                              className="grid h-6 w-6 place-items-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                          <span className="w-14 text-right text-xs font-medium tabular-nums">
                            {formatMoney(line.price * line.qty)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQty(line.id, -line.qty)}
                            className="rounded p-1 text-gray-300 hover:text-red-500"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border)] bg-white p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">Total</span>
                    <span className="text-lg font-semibold tabular-nums">
                      {formatMoney(cartTotal)}
                    </span>
                  </div>

                  {formError ? (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
                      <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                      {formError}
                    </div>
                  ) : null}

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost flex-1"
                      onClick={() => setOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary flex-1"
                      disabled={saving || cart.length === 0}
                    >
                      {saving ? <Spinner /> : null}
                      Record order
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

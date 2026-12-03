"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Plus,
  Pencil,
  Search,
  Power,
  UtensilsCrossed,
  X,
  AlertTriangle,
} from "lucide-react";
import { Badge, Card, EmptyState, SectionHeader, Spinner } from "./ui";
import { formatMoney } from "@/lib/format";

type Category = { id: string; name: string; _count?: { items: number } };
type Item = {
  id: string;
  name: string;
  description: string | null;
  price: string | number;
  cost: string | number;
  isActive: boolean;
  categoryId: string;
  category: { id: string; name: string };
};

type FormState = {
  id?: string;
  name: string;
  description: string;
  categoryId: string;
  price: string;
  cost: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  name: "",
  description: "",
  categoryId: "",
  price: "",
  cost: "",
  isActive: true,
};

export function MenuView({ canManage }: { canManage: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, catsRes] = await Promise.all([
        fetch("/api/menu-items", { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
      ]);
      if (!itemsRes.ok) throw new Error("items");
      const itemsData = await itemsRes.json();
      const catsData = await catsRes.json();
      setItems(itemsData.items ?? []);
      setCategories(catsData.categories ?? []);
    } catch {
      setError("Could not load the menu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      const matchQ =
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.category.name.toLowerCase().includes(q);
      const matchCat = !categoryFilter || i.categoryId === categoryFilter;
      return matchQ && matchCat;
    });
  }, [items, search, categoryFilter]);

  function openCreate() {
    setForm({ ...emptyForm, categoryId: categories[0]?.id ?? "" });
    setError(null);
  }

  function openEdit(item: Item) {
    setForm({
      id: item.id,
      name: item.name,
      description: item.description ?? "",
      categoryId: item.categoryId,
      price: String(Number(item.price)),
      cost: String(Number(item.cost)),
      isActive: item.isActive,
    });
    setError(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        categoryId: form.categoryId,
        price: Number(form.price),
        cost: Number(form.cost),
        isActive: form.isActive,
      };
      const res = await fetch(
        form.id ? `/api/menu-items/${form.id}` : "/api/menu-items",
        {
          method: form.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not save the item.");
        return;
      }
      setForm(null);
      setNotice(form.id ? "Item updated." : "Item added to the menu.");
      setTimeout(() => setNotice(null), 3500);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: Item) {
    const res = await fetch(`/api/menu-items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Menu</h1>
          <p className="text-sm text-gray-500">
            {items.length} items · {categories.length} categories
          </p>
        </div>
        {canManage ? (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={15} /> Add item
          </button>
        ) : null}
      </div>

      {notice ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              className="input pl-9"
              placeholder="Search items or categories…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select w-auto min-w-[160px]"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 skeleton" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No menu items found"
            hint="Adjust the filters or add a new dish."
            icon={<UtensilsCrossed size={22} />}
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th className="text-right">Price</th>
                  <th className="text-right">Cost</th>
                  <th className="text-right">Margin</th>
                  <th>Status</th>
                  {canManage ? <th className="text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const price = Number(item.price);
                  const cost = Number(item.cost);
                  const margin = price > 0 ? ((price - cost) / price) * 100 : 0;
                  return (
                    <tr key={item.id} className={item.isActive ? "" : "opacity-55"}>
                      <td>
                        <p className="font-medium">{item.name}</p>
                        {item.description ? (
                          <p className="max-w-[320px] truncate text-xs text-gray-400">
                            {item.description}
                          </p>
                        ) : null}
                      </td>
                      <td className="text-gray-600">{item.category.name}</td>
                      <td className="text-right tabular-nums">{formatMoney(price)}</td>
                      <td className="text-right tabular-nums text-gray-500">
                        {formatMoney(cost)}
                      </td>
                      <td className="text-right">
                        <Badge tone={margin >= 60 ? "green" : margin >= 40 ? "amber" : "red"}>
                          {margin.toFixed(0)}%
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={item.isActive ? "green" : "gray"}>
                          {item.isActive ? "Active" : "Retired"}
                        </Badge>
                      </td>
                      {canManage ? (
                        <td className="text-right">
                          <div className="inline-flex gap-1">
                            <button
                              className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                              onClick={() => openEdit(item)}
                              title="Edit"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                              onClick={() => toggleActive(item)}
                              title={item.isActive ? "Retire item" : "Reactivate"}
                            >
                              <Power size={15} />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {form ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h3 className="text-sm font-semibold">
                {form.id ? "Edit menu item" : "New menu item"}
              </h3>
              <button
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100"
                onClick={() => setForm(null)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={save} className="space-y-3 p-5">
              <div>
                <label className="label">Name</label>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Truffle Mushroom Pizza"
                />
              </div>

              <div>
                <label className="label">Category</label>
                <select
                  className="select"
                  required
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                >
                  <option value="">Select a category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Selling price</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="12.50"
                  />
                </div>
                <div>
                  <label className="label">Food cost</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.cost}
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                    placeholder="4.10"
                  />
                </div>
              </div>

              <div>
                <label className="label">Description</label>
                <textarea
                  className="input min-h-[70px] resize-y"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Short description shown on the menu"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 accent-[#ea580c]"
                />
                Available for new orders
              </label>

              {error ? (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  {error}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setForm(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <Spinner /> : null}
                  {form.id ? "Save changes" : "Add item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

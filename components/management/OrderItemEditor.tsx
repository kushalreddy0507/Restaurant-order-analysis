"use client";

import { useState, type FormEvent } from "react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import type { MenuItem, Order } from "@/lib/management/model";

type EditableLine = { id?: string; menuItemId: string; name: string; quantity: number };

export function OrderItemEditor({ order, menu, onSave, onCancel }: { order: Order; menu: MenuItem[]; onSave: (order: Order) => void; onCancel: () => void }) {
  const [expectedItems] = useState(() => order.items.map(({ id, quantity }) => ({ id, quantity })));
  const [draft, setDraft] = useState<EditableLine[]>(() => order.items.map(({ id, menuItemId, name, quantity }) => ({ id, menuItemId, name, quantity })));
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const available = menu.filter((item) => item.stockQuantity > 0 && !draft.some((line) => line.menuItemId === item.id));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !draft.length) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await apiClient.patch<{ order: Order }>(`/orders/${order.id}/items`, {
        expectedItems,
        items: draft.map(({ id, menuItemId, quantity }) => ({ id, menuItemId, quantity })),
      });
      onSave(data.order);
    } catch (failure) {
      setError(apiErrorMessage(failure, "Order items could not be saved."));
    } finally { setBusy(false); }
  }

  return <form className="mt-3 grid gap-2" onSubmit={save}>
    <fieldset className="grid gap-2" disabled={busy}>
      <legend className="font-semibold">Edit order items</legend>
      {draft.map((line, index) => <div key={line.id ?? line.menuItemId} className="flex flex-wrap items-center gap-2">
        <label className="flex flex-1 items-center justify-between gap-2">{line.name}<input className="mg-input max-w-16" aria-label={`Quantity for ${line.name}`} type="number" min={1} max={100} step={1} required value={line.quantity || ""} onChange={(event) => {
          const quantity = Number(event.target.value);
          setDraft((current) => current.map((item, position) => position === index ? { ...item, quantity } : item));
        }} /></label>
        <button type="button" className="mg-btn mg-btn-ghost" aria-label={`Remove ${line.name}`} onClick={() => setDraft((current) => current.filter((_, position) => position !== index))}>Remove</button>
      </div>)}
      {available.length ? <div className="flex gap-2"><select className="mg-input" aria-label="Menu item to add" value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Choose a menu item</option>{available.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" className="mg-btn mg-btn-ghost" disabled={!selected} onClick={() => {
        const item = available.find((candidate) => candidate.id === selected);
        if (item) setDraft((current) => [...current, { menuItemId: item.id, name: item.name, quantity: 1 }]);
        setSelected("");
      }}>Add</button></div> : null}
    </fieldset>
    {error ? <p role="alert">{error}</p> : null}
    {!draft.length ? <p>Keep at least one item or cancel the order.</p> : null}
    <div className="flex gap-2"><button className="mg-btn mg-btn-primary" disabled={busy || !draft.length}>{busy ? "Saving…" : "Save items"}</button><button type="button" className="mg-btn mg-btn-ghost" disabled={busy} onClick={onCancel}>Close editor</button></div>
  </form>;
}

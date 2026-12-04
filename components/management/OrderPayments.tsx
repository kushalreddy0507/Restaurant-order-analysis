"use client";

import { useEffect, useState, type FormEvent } from "react";
import { currency } from "@/lib/management/analytics";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import type { Order } from "@/lib/management/model";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";
import { LedgerCell, LedgerTable } from "./LedgerTable";

export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";
export type Payment = { id: string; amount: number; method: "CASH" | "CARD" | "UPI"; status: PaymentStatus; order: { orderNumber: number } };
type PaymentInput = { orderId: string; amount: number; method: Payment["method"]; status: PaymentStatus };
export type PaymentSource = {
  list: (restaurantId: string, page: number) => Promise<{ payments: Payment[]; pages: number }>;
  record: (input: PaymentInput) => Promise<unknown>;
  update: (id: string, status: PaymentStatus) => Promise<PaymentStatus>;
};
const statuses: Record<PaymentStatus, string> = { PENDING: "Pending", PAID: "Paid", FAILED: "Failed", REFUNDED: "Refunded" };

const livePayments: PaymentSource = {
  async list(restaurantId, page) {
    const { data } = await apiClient.get<{ payments: Payment[]; pagination: { pages: number } }>("/payments", { params: { restaurantId, page, limit: 25 } });
    return { payments: data.payments, pages: data.pagination.pages };
  },
  record: (input) => apiClient.post("/payments", input),
  async update(id, status) {
    const { data } = await apiClient.patch<{ payment: { status: PaymentStatus } }>(`/payments/${id}/status`, { status });
    return data.payment.status;
  },
};

function PaymentEntry({ orders, source, onSave, onClose }: { orders: Order[]; source: PaymentSource; onSave: () => void; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await source.record({ orderId: String(fields.get("orderId") ?? ""), method: fields.get("method") as Payment["method"], status: fields.get("status") as PaymentStatus, amount: Number(fields.get("amount")) });
      onSave();
    } catch (failure) {
      setError(apiErrorMessage(failure, "The payment could not be recorded."));
    } finally { setSaving(false); }
  }

  return <form className="grid gap-3 px-4 pb-4" onSubmit={save}>
    <fieldset className="grid gap-2 sm:grid-cols-2" disabled={saving}>
      <label className="grid gap-1">Order<select className="mg-input" name="orderId" required defaultValue=""><option value="">Choose an order</option>{orders.map((order) => <option key={order.id} value={order.id}>#{order.orderNumber} · {order.customerName}</option>)}</select></label>
      <label className="grid gap-1">Amount (₹)<input className="mg-input" type="number" name="amount" required min="0.01" step="0.01" /></label>
      <label className="grid gap-1">Method<select className="mg-input" name="method"><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option></select></label>
      <label className="grid gap-1">Status<select className="mg-input" name="status"><option value="PENDING">Pending</option><option value="PAID">Paid</option><option value="FAILED">Failed</option></select></label>
    </fieldset>
    {error ? <p role="alert">{error}</p> : null}
    <div className="flex gap-2"><button className="mg-btn mg-btn-primary" disabled={saving}>{saving ? "Recording…" : "Save payment"}</button><button type="button" className="mg-btn mg-btn-ghost" disabled={saving} onClick={onClose}>Cancel</button></div>
  </form>;
}

export function OrderPayments({ restaurantId, orders, canManage, revision, source = livePayments }: { restaurantId: string; orders: Order[]; canManage: boolean; revision: number; source?: PaymentSource }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [recording, setRecording] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reload, setReload] = useState(0);
  const payableOrders = orders.filter((order) => order.status !== "CANCELLED");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    source.list(restaurantId, page)
      .then(({ payments: rows, pages: lastPage }) => { if (active) { setPayments(rows); setPages(Math.max(1, lastPage)); } })
      .catch((failure) => { if (active) { setPayments([]); setError(apiErrorMessage(failure, "Payments could not be loaded.")); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [restaurantId, page, revision, reload, source]);

  async function update(id: string, status: PaymentStatus) {
    if (savingId) return;
    setSavingId(id);
    setError("");
    try {
      const updated = await source.update(id, status);
      setPayments((current) => current.map((payment) => payment.id === id ? { ...payment, status: updated } : payment));
    } catch (failure) { setError(apiErrorMessage(failure, "Payment status could not be updated.")); }
    finally { setSavingId(""); }
  }

  return <Panel>
    <PanelHeading title="Payments" hint="Payment method and settlement status for orders at this outlet." action={canManage && payableOrders.length > 0 && !recording ? <button type="button" className="mg-btn mg-btn-ghost" onClick={() => setRecording(true)}>Record payment</button> : undefined} />
    {recording ? <PaymentEntry orders={payableOrders} source={source} onSave={() => { setRecording(false); setPage(1); setReload((value) => value + 1); }} onClose={() => setRecording(false)} /> : null}
    {error ? <p className="px-4 pb-3" role="alert">{error}</p> : null}
    {loading ? <p className="px-4 pb-4" role="status">Loading payments…</p> : payments.length ? <LedgerTable label="Payments" columns={canManage ? ["Order", "Method", "Amount", "Status", "Update status"] : ["Order", "Method", "Amount", "Status"]}>
      {payments.map((payment) => <tr key={payment.id} role="row">
        <LedgerCell label="Order"><strong>#{payment.order.orderNumber}</strong></LedgerCell>
        <LedgerCell label="Method">{payment.method}</LedgerCell>
        <LedgerCell label="Amount">{currency(payment.amount)}</LedgerCell>
        <LedgerCell label="Status"><StatusPill tone={payment.status === "PAID" ? "green" : payment.status === "FAILED" ? "red" : "amber"}>{statuses[payment.status]}</StatusPill></LedgerCell>
        {canManage ? <LedgerCell label="Update status" action><select className="mg-input mg-payment-status-select" aria-label={`Payment status for order ${payment.order.orderNumber}, ${payment.method}, ${currency(payment.amount)}`} value={payment.status} disabled={Boolean(savingId)} onChange={(event) => void update(payment.id, event.target.value as PaymentStatus)}>{(Object.keys(statuses) as PaymentStatus[]).map((status) => <option key={status} value={status}>{statuses[status]}</option>)}</select></LedgerCell> : null}
      </tr>)}
    </LedgerTable> : !error ? <div className="mg-empty"><strong>No payment records for this outlet yet</strong></div> : null}
    {pages > 1 ? <nav className="flex items-center justify-between gap-2 px-4 py-3" aria-label="Payments pagination"><button type="button" className="mg-btn mg-btn-ghost" disabled={loading || Boolean(savingId) || page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="mg-btn mg-btn-ghost" disabled={loading || Boolean(savingId) || page >= pages} onClick={() => setPage(page + 1)}>Next</button></nav> : null}
  </Panel>;
}

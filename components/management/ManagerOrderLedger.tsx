"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { currency } from "@/lib/management/analytics";
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL, type Order, type Restaurant } from "@/lib/management/model";
import { Panel, PanelHeading } from "./ManagementShared";
import { OrderPayments, type PaymentSource } from "./OrderPayments";
import { LedgerCell, LedgerTable } from "./LedgerTable";

const MANAGER_ORDER_PAGE_SIZE = 20;
type Outlet = Pick<Restaurant, "id" | "name">;
export type ManagerOrderSource = {
  outlets: () => Promise<Outlet[]>;
  orders: (outletId: string, page: number, limit: number) => Promise<{ orders: Order[]; pages: number }>;
  payments?: PaymentSource;
};

const liveOrders: ManagerOrderSource = {
  async outlets() {
    const { data } = await apiClient.get<{ restaurants: Outlet[] }>("/restaurants", { params: { limit: 100 } });
    return data.restaurants;
  },
  async orders(restaurantId, page, limit) {
    const { data } = await apiClient.get<{ orders: Order[]; pagination: { pages: number } }>("/orders", { params: { restaurantId, page, limit } });
    return { orders: data.orders, pages: data.pagination.pages };
  },
};

export function ManagerOrderLedger({ source = liveOrders }: { source?: ManagerOrderSource }) {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [outletsLoading, setOutletsLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setOutletsLoading(true);
    setError("");
    source.outlets().then((rows) => {
      if (!active) return;
      setOutlets(rows);
      setOutletId((current) => rows.find((outlet) => outlet.id === current)?.id ?? rows[0]?.id ?? "");
    }).catch((failure) => { if (active) setError(apiErrorMessage(failure, "Outlets could not be loaded.")); })
      .finally(() => { if (active) setOutletsLoading(false); });
    return () => { active = false; };
  }, [source, revision]);

  useEffect(() => {
    if (!outletId) return;
    let active = true;
    setLoading(true);
    setError("");
    source.orders(outletId, page, MANAGER_ORDER_PAGE_SIZE).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, result.pages);
      if (page > lastPage) { setPage(lastPage); return; }
      setOrders(result.orders);
      setPages(lastPage);
    }).catch((failure) => { if (active) { setOrders([]); setError(apiErrorMessage(failure, "Orders could not be loaded.")); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [outletId, page, source, revision]);

  return <div className="mg-content-page">
    <div className="mg-page-heading"><h1>Orders &amp; Payments</h1>{source === liveOrders ? <Link className="mg-btn mg-btn-ghost" href="/management">Open ordering</Link> : null}</div>
    {outletsLoading ? <p role="status">Loading outlets…</p> : outlets.length ? <label className="flex items-center gap-2">Outlet<select className="mg-simple-select" value={outletId} onChange={(event) => { setLoading(true); setOrders([]); setOutletId(event.target.value); setPage(1); }}>{outlets.map((outlet) => <option value={outlet.id} key={outlet.id}>{outlet.name}</option>)}</select></label> : !error ? <p>Add an outlet in Manage Studio to start reviewing its orders.</p> : null}
    {error ? <div><p role="alert">{error}</p><button type="button" className="mg-btn mg-btn-ghost" onClick={() => setRevision((value) => value + 1)}>Retry</button></div> : null}
    {outletId ? <>
      <Panel><PanelHeading title="Orders" />
        {loading ? <p className="px-5 pb-5" role="status">Loading orders…</p> : orders.length ? <LedgerTable label="Orders" columns={["Order", "Customer", "Type", "Status", "Total"]}>
          {orders.map((order) => <tr key={order.id} role="row">
            <LedgerCell label="Order"><strong>#{order.orderNumber}</strong></LedgerCell>
            <LedgerCell label="Customer">{order.customerName}</LedgerCell>
            <LedgerCell label="Type">{ORDER_TYPE_LABEL[order.type]}</LedgerCell>
            <LedgerCell label="Status">{ORDER_STATUS_LABEL[order.status] ?? order.status}</LedgerCell>
            <LedgerCell label="Total">{currency(order.items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))}</LedgerCell>
          </tr>)}
        </LedgerTable> : !error ? <p className="px-5 pb-5">No orders at this outlet yet.</p> : null}
        {pages > 1 ? <nav className="flex items-center justify-between gap-2 p-4" aria-label="Orders pagination"><button type="button" className="mg-btn mg-btn-ghost" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="mg-btn mg-btn-ghost" disabled={loading || page >= pages} onClick={() => setPage(page + 1)}>Next</button></nav> : null}
      </Panel>
      <OrderPayments key={outletId} restaurantId={outletId} orders={loading ? [] : orders} canManage revision={revision} source={source.payments} />
    </> : null}
  </div>;
}

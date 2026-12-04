"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Bike, Check, Clock3, PackageCheck, ShoppingBag, Utensils } from "lucide-react";
import type { ManagementState, MenuItem, Order, OrderStatus } from "@/lib/management/model";
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from "@/lib/management/model";
import { activeOnlineOrders, currency } from "@/lib/management/analytics";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { CartPanel } from "./MenuSection";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";

const TONE: Record<OrderStatus, "neutral" | "green" | "amber" | "blue" | "red" | "purple"> = {
  PLACED: "amber", PREPARING: "blue", READY: "purple", DELIVERED: "green", SERVED: "green", CANCELLED: "red",
};

function OrderCard({ order, isQueueHead, queuePosition, canManageOrders, canRequestRefund, onAdvance, onCancel, onRequestRefund }: { order: Order; isQueueHead: boolean; queuePosition?: number; canManageOrders: boolean; canRequestRefund: boolean; onAdvance: () => void; onCancel: () => void; onRequestRefund: (orderId: string, orderItemId: string, reason: string) => void }) {
  const isOnline = order.type !== "DINE_IN";
  const [refundLineId, setRefundLineId] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const nextLabel = order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : order.type === "DINE_IN" ? "Mark served" : "Mark delivered";
  return <article className="mg-order-card"><div className="mg-order-card-top"><div className="mg-order-number"><span className="mg-order-type-icon">{order.type === "DINE_IN" ? <Utensils size={16} /> : order.type === "TAKEAWAY" ? <ShoppingBag size={16} /> : <Bike size={16} />}</span><div><strong>#{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {order.customerName || "Guest"}</small></div></div><div className="mg-order-badges">{isOnline && queuePosition ? <span className="mg-queue-badge">Queue #{queuePosition}</span> : null}<StatusPill tone={TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</StatusPill></div></div>
    <div className="mg-order-meta"><span>{ORDER_TYPE_LABEL[order.type]}{order.tableId ? ` · Table ${order.tableId.slice(-3)}` : ""}</span><strong>{currency(order.items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0))}</strong></div>
    <div className="mg-order-lines">{order.items.map((line) => <div className="mg-order-line" key={line.id}><span>{line.quantity} × {line.name}{line.refundedQuantity ? <small> · {line.refundedQuantity} refunded</small> : null}</span><span>{currency(line.quantity * line.unitPrice)}</span>{canRequestRefund && ["DELIVERED", "SERVED", "COMPLETED"].includes(order.status) && line.refundedQuantity < line.quantity ? <button className="mg-order-refund-link" onClick={() => setRefundLineId(refundLineId === line.id ? "" : line.id)}>Request refund</button> : null}{refundLineId === line.id ? <div className="mg-order-refund-form"><input value={refundReason} onChange={(event) => setRefundReason(event.target.value)} placeholder="Reason for the request" maxLength={500} /><button className="mg-btn mg-btn-primary" disabled={refundReason.trim().length < 3} onClick={() => { onRequestRefund(order.id, line.id, refundReason.trim()); setRefundLineId(""); setRefundReason(""); }}>Send request</button></div> : null}</div>)}</div>
    {canManageOrders && isOnline && isQueueHead && !["DELIVERED", "CANCELLED", "SERVED"].includes(order.status) ? <div className="mg-order-actions"><span><Clock3 size={14} /> First in the kitchen queue</span><button className="mg-btn mg-btn-primary" onClick={onAdvance}>{nextLabel}<ArrowRight size={14} /></button></div> : null}
    {canManageOrders && !isOnline && ["PLACED", "PREPARING", "READY"].includes(order.status) ? <div className="mg-order-actions"><span><Utensils size={14} /> Table {order.tableId?.slice(-3) ?? "service"}</span><button className="mg-btn mg-btn-ghost" onClick={onAdvance}>{order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : "Mark served"}</button></div> : null}
    {(canManageOrders || order.status === "PLACED") && ["PLACED", "PREPARING", "READY"].includes(order.status) ? <button className="mg-cancel-order" onClick={onCancel}>Cancel order</button> : null}
  </article>;
}

export function OrdersSection({ restaurantId, state, currentItems, cartTotal, canManageOrders, canRequestRefund, onAdd, onRemove, onCheckout, checkoutBusy = false, onAdvance, onCancel, onRequestRefund }: {
  restaurantId: string;
  state: ManagementState;
  currentItems: MenuItem[];
  cartTotal: number;
  canManageOrders: boolean;
  canRequestRefund: boolean;
  onAdd: (item: MenuItem) => void;
  onRemove: (itemId: string) => void;
  onCheckout: (method: "CASH" | "CARD" | "UPI") => void;
  checkoutBusy?: boolean;
  onAdvance: (orderId: string) => void;
  onCancel: (orderId: string) => void;
  onRequestRefund: (orderId: string, orderItemId: string, reason: string) => void;
}) {
  type Payment = { id: string; orderId: string; amount: number; method: "CASH" | "CARD" | "UPI"; status: "PENDING" | "PAID" | "FAILED" | "REFUNDED"; order: { orderNumber: number; restaurant: { id: string; name: string; slug: string } } };
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "UPI">("CASH");
  const [paymentError, setPaymentError] = useState("");
  const [savingPaymentId, setSavingPaymentId] = useState("");
  useEffect(() => {
    let active = true;
    apiClient.get<{ payments: Payment[] }>("/payments", { params: { limit: 200 } })
      .then(({ data }) => { if (active) setPayments(data.payments.filter((payment) => payment.order.restaurant.id === restaurantId)); })
      .catch((error) => { if (active) setPaymentError(apiErrorMessage(error, "Payments could not be loaded.")); });
    return () => { active = false; };
  }, [restaurantId]);

  async function updatePayment(id: string, status: Payment["status"]) {
    setSavingPaymentId(id);
    setPaymentError("");
    try {
      const { data } = await apiClient.patch<{ payment: Payment }>(`/payments/${id}/status`, { status });
      setPayments((current) => current.map((payment) => payment.id === id ? { ...payment, ...data.payment } : payment));
    } catch (error) { setPaymentError(apiErrorMessage(error, "Payment status could not be updated.")); }
    finally { setSavingPaymentId(""); }
  }

  const orders = state.orders.filter((order) => order.restaurantId === restaurantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const queue = activeOnlineOrders(state, restaurantId);
  const queuePosition = (order: Order) => order.queuePosition ?? queue.findIndex((candidate) => candidate.id === order.id) + 1;
  return <div className="mg-content-page">
    <div className="mg-page-heading"><div><span className="mg-kicker">FROM YOUR TABLE TO THE KITCHEN</span><h1>My orders</h1><p>Your current order, live kitchen queue, and everything you’ve ordered before.</p></div><span className="mg-result-count"><PackageCheck size={14} /> {orders.length} orders</span></div>
    <div className="mg-orders-layout"><div className="mg-orders-main">
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-kitchen-queue"><div className="mg-queue-heading"><div><span className="mg-kicker">LIVE KITCHEN QUEUE</span><h2>We’ve got your order.</h2><p>Orders are prepared in the order they arrive.</p></div><span className="mg-queue-count">{Math.max(queue.length, ...queue.map((order) => order.queuePosition ?? 0))}<small>in line</small></span></div><div className="mg-queue-progress">{queue.slice(0, 6).map((order, index) => <div className={`mg-queue-node ${queuePosition(order) === 1 ? "first" : ""}`} key={order.id}><span>{queuePosition(order) === 1 ? <Clock3 size={15} /> : queuePosition(order)}</span><small>{queuePosition(order) === 1 ? "Up next" : `#${order.orderNumber}`}</small></div>)}</div></Panel> : null}
      <Panel><PanelHeading title="Order history" hint="The latest activity at this restaurant." />{orders.length ? <div className="mg-order-list">{orders.map((order) => <OrderCard key={order.id} order={order} isQueueHead={queuePosition(order) === 1} queuePosition={queuePosition(order) || undefined} canManageOrders={canManageOrders} canRequestRefund={canRequestRefund} onAdvance={() => onAdvance(order.id)} onCancel={() => onCancel(order.id)} onRequestRefund={onRequestRefund} />)}</div> : <div className="mg-empty"><span>⌑</span><strong>No orders just yet</strong><small>Explore the menu and place your first order.</small></div>}</Panel>
      <Panel><PanelHeading title="Payments" hint="Payment method and settlement status for orders at this outlet." />
        {paymentError ? <p className="mg-filter-caption" role="alert">{paymentError}</p> : null}
        {payments.length ? <div className="mg-table-scroll"><table className="mg-data-table"><thead><tr><th>Order</th><th>Method</th><th>Amount</th><th>Status</th>{canManageOrders ? <th>Update</th> : null}</tr></thead><tbody>{payments.slice(0, 25).map((payment) => <tr key={payment.id}><td><strong>#{payment.order.orderNumber}</strong></td><td>{payment.method}</td><td>{currency(payment.amount)}</td><td><StatusPill tone={payment.status === "PAID" ? "green" : payment.status === "FAILED" ? "red" : "amber"}>{payment.status}</StatusPill></td>{canManageOrders ? <td><select aria-label={`Payment status for order ${payment.order.orderNumber}`} value={payment.status} disabled={savingPaymentId === payment.id} onChange={(event) => void updatePayment(payment.id, event.target.value as Payment["status"])}><option value="PENDING">Pending</option><option value="PAID">Paid</option><option value="FAILED">Failed</option><option value="REFUNDED">Refunded</option></select></td> : null}</tr>)}</tbody></table></div> : <div className="mg-empty"><strong>No payment records for this outlet yet</strong></div>}
      </Panel>
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-queue-rule"><Check size={17} /><div><strong>FIFO ordering is on</strong><small>The kitchen can only advance the oldest active online order. Your queue position moves as orders are completed.</small></div></Panel> : null}
    </div><div className="mg-order-cart-column"><label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><span>Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as "CASH" | "CARD" | "UPI")}><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option></select></label><CartPanel items={currentItems} cart={state.cart} onAdd={onAdd} onRemove={onRemove} total={cartTotal} onCheckout={() => onCheckout(paymentMethod)} checkoutBusy={checkoutBusy} orderType={state.orderType} hasActiveReservation={Boolean(state.activeReservationId)} /><div className="mg-order-help"><span>✦</span><div><strong>Need a hand?</strong><small>Ask our team and we’ll be happy to help.</small></div></div></div></div>
  </div>;
}

"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Bike, Check, Clock3, PackageCheck, ShoppingBag, Utensils } from "lucide-react";
import type { ManagementState, MenuItem, Order, OrderStatus } from "@/lib/management/model";
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from "@/lib/management/model";
import { activeOnlineOrders, currency } from "@/lib/management/analytics";
import { CartPanel } from "./MenuSection";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";
import { OrderItemEditor } from "./OrderItemEditor";
import { CheckoutCustomer } from "./CheckoutCustomer";
import { OrderPayments } from "./OrderPayments";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";

const TONE: Record<OrderStatus, "neutral" | "green" | "amber" | "blue" | "red" | "purple"> = {
  PLACED: "amber", PREPARING: "blue", READY: "purple", DELIVERED: "green", SERVED: "green", CANCELLED: "red",
};

function CustomerOrderTrack({ order, queuePosition }: { order: Order; queuePosition?: number }) {
  if (order.status === "CANCELLED") return <div className="mg-customer-order-track is-cancelled"><strong>Order cancelled</strong><small>If a payment was taken, the Mise team will follow up about your refund.</small></div>;
  const steps = order.type === "DINE_IN" ? ["PLACED", "PREPARING", "READY", "SERVED"] : ["PLACED", "PREPARING", "READY", "DELIVERED"];
  const current = steps.indexOf(order.status);
  const completed = current === steps.length - 1;
  const estimate = order.estimatedMinutes ?? (queuePosition ? queuePosition * 15 : undefined);
  const statusText = order.status === "READY" ? order.type === "DINE_IN" ? "Your order is ready at the table." : "Your order is ready for collection." : completed ? order.type === "DINE_IN" ? "Enjoy your meal." : "Your order has been delivered." : estimate ? "Estimated kitchen time: about " + estimate + " minutes." : "We’ll refresh your order as the kitchen moves it along.";
  return <div className="mg-customer-order-track" aria-label="Live order progress">
    <div className="mg-track-heading"><strong>LIVE ORDER</strong><span>{statusText}</span></div>
    <div className="mg-track-steps">{steps.map((step, index) => <div key={step} className={`mg-track-step ${index <= Math.max(current, 0) ? "is-complete" : ""} ${index === current ? "is-current" : ""}`}><i>{index < current || completed ? <Check size={11} /> : index + 1}</i><small>{step === "PLACED" ? "Received" : step === "PREPARING" ? "Preparing" : step === "READY" ? "Ready" : step === "SERVED" ? "Served" : "On its way"}</small></div>)}</div>
  </div>;
}

function OrderCard({ order, menu, isQueueHead, queuePosition, canManageOrders, canRequestRefund, onAdvance, onCancel, onRequestRefund, onOrderEdit }: { order: Order; menu: MenuItem[]; isQueueHead: boolean; queuePosition?: number; canManageOrders: boolean; canRequestRefund: boolean; onAdvance: () => void; onCancel: () => void; onRequestRefund: (orderId: string, orderItemId: string, reason: string) => void; onOrderEdit: (order: Order) => void }) {
  const isOnline = order.type !== "DINE_IN";
  const [refundLineId, setRefundLineId] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [editing, setEditing] = useState(false);
  const editOpen = editing && order.status === "PLACED";
  const nextLabel = order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : order.type === "DINE_IN" ? "Mark served" : "Mark delivered";
  return <article className="mg-order-card"><div className="mg-order-card-top"><div className="mg-order-number"><span className="mg-order-type-icon">{order.type === "DINE_IN" ? <Utensils size={16} /> : order.type === "TAKEAWAY" ? <ShoppingBag size={16} /> : <Bike size={16} />}</span><div><strong>#{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {order.customerName || "Guest"}</small></div></div><div className="mg-order-badges">{isOnline && queuePosition ? <span className="mg-queue-badge">Queue #{queuePosition}</span> : null}<StatusPill tone={TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</StatusPill></div></div>
    {canRequestRefund ? <CustomerOrderTrack order={order} queuePosition={queuePosition} /> : null}
    <div className="mg-order-meta"><span>{ORDER_TYPE_LABEL[order.type]}{order.tableId ? ` · Table ${order.tableLabel ?? order.tableId.slice(-3)}` : ""}</span><strong>{currency(order.items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0))}</strong></div>
    <div className="mg-order-lines">{order.items.map((line) => <div className="mg-order-line" key={line.id}><span>{line.quantity} × {line.name}{line.refundedQuantity ? <small> · {line.refundedQuantity} refunded</small> : null}</span><span>{currency(line.quantity * line.unitPrice)}</span>{canRequestRefund && ["DELIVERED", "SERVED", "COMPLETED"].includes(order.status) && line.refundedQuantity < line.quantity ? <button className="mg-order-refund-link" onClick={() => setRefundLineId(refundLineId === line.id ? "" : line.id)}>Request refund</button> : null}{refundLineId === line.id ? <div className="mg-order-refund-form"><input value={refundReason} onChange={(event) => setRefundReason(event.target.value)} placeholder="Reason for the request" maxLength={500} /><button className="mg-btn mg-btn-primary" disabled={refundReason.trim().length < 3} onClick={() => { onRequestRefund(order.id, line.id, refundReason.trim()); setRefundLineId(""); setRefundReason(""); }}>Send request</button></div> : null}</div>)}</div>
    {order.status === "PLACED" ? editing ? <OrderItemEditor order={order} menu={menu} onSave={(updated) => { setEditing(false); onOrderEdit(updated); }} onCancel={() => setEditing(false)} /> : <button type="button" className="mg-btn mg-btn-ghost mt-2" onClick={() => setEditing(true)}>Edit items</button> : null}
    {!editOpen && canManageOrders && isOnline && isQueueHead && !["DELIVERED", "CANCELLED", "SERVED"].includes(order.status) ? <div className="mg-order-actions"><span><Clock3 size={14} /> First in the kitchen queue</span><button className="mg-btn mg-btn-primary" onClick={onAdvance}>{nextLabel}<ArrowRight size={14} /></button></div> : null}
    {!editOpen && canManageOrders && !isOnline && ["PLACED", "PREPARING", "READY"].includes(order.status) ? <div className="mg-order-actions"><span><Utensils size={14} /> Table {order.tableLabel ?? order.tableId?.slice(-3) ?? "service"}</span><button className="mg-btn mg-btn-ghost" onClick={onAdvance}>{order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : "Mark served"}</button></div> : null}
    {!editOpen && (canManageOrders || order.status === "PLACED") && ["PLACED", "PREPARING", "READY"].includes(order.status) ? <button className="mg-cancel-order" onClick={onCancel}>Cancel order</button> : null}
  </article>;
}

export function OrdersSection({ restaurantId, state, currentItems, cartTotal, canManageOrders, canSelectCustomer, canRequestRefund, onAdd, onRemove, onCheckout, checkoutBusy = false, onAdvance, onCancel, onRequestRefund, onOrderEdit }: {
  restaurantId: string;
  state: ManagementState;
  currentItems: MenuItem[];
  cartTotal: number;
  canManageOrders: boolean;
  canSelectCustomer: boolean;
  canRequestRefund: boolean;
  onAdd: (item: MenuItem) => void;
  onRemove: (itemId: string) => void;
  onCheckout: (method: "CASH" | "CARD" | "UPI", customerId?: string, giftCardCode?: string) => Promise<boolean>;
  checkoutBusy?: boolean;
  onAdvance: (orderId: string) => void;
  onCancel: (orderId: string) => void;
  onRequestRefund: (orderId: string, orderItemId: string, reason: string) => void;
  onOrderEdit: (order: Order) => void;
}) {
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "UPI">("CASH");
  const [paymentVersion, setPaymentVersion] = useState(0);
  const [customerId, setCustomerId] = useState("");
  const [giftCardCode, setGiftCardCode] = useState("");
  const [giftCardCredit, setGiftCardCredit] = useState(0);
  const [giftCardNotice, setGiftCardNotice] = useState("");
  const [checkingGiftCard, setCheckingGiftCard] = useState(false);

  useEffect(() => { setGiftCardCredit(0); setGiftCardNotice(""); }, [cartTotal]);

  async function checkout() {
    if (await onCheckout(paymentMethod, customerId || undefined, giftCardCredit > 0 ? giftCardCode.trim() : undefined)) {
      setCustomerId("");
      setGiftCardCode("");
      setGiftCardCredit(0);
      setGiftCardNotice("");
      setPaymentVersion((version) => version + 1);
    }
  }

  async function applyGiftCard() {
    if (!giftCardCode.trim() || checkingGiftCard || cartTotal <= 0) return;
    setCheckingGiftCard(true); setGiftCardCredit(0); setGiftCardNotice("");
    try {
      const { data } = await apiClient.post<{ balance: number; applied: number; remainingDue: number }>("/gift-cards/check", { code: giftCardCode.trim(), total: cartTotal });
      setGiftCardCredit(data.applied);
      setGiftCardNotice("₹" + data.applied.toLocaleString("en-IN") + " will be applied to this order.");
    } catch (error) { setGiftCardNotice(apiErrorMessage(error, "That gift card could not be applied.")); }
    finally { setCheckingGiftCard(false); }
  }

  const orders = state.orders.filter((order) => order.restaurantId === restaurantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const queue = activeOnlineOrders(state, restaurantId);
  const queuePosition = (order: Order) => order.queuePosition ?? queue.findIndex((candidate) => candidate.id === order.id) + 1;
  return <div className="mg-content-page">
    <div className="mg-page-heading"><div><span className="mg-kicker">FROM YOUR TABLE TO THE KITCHEN</span><h1>My orders</h1><p>Your current order, live kitchen queue, and everything you’ve ordered before.</p></div><span className="mg-result-count"><PackageCheck size={14} /> {orders.length} orders</span></div>
    <div className="mg-orders-layout"><div className="mg-orders-main">
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-kitchen-queue"><div className="mg-queue-heading"><div><span className="mg-kicker">LIVE KITCHEN QUEUE</span><h2>We’ve got your order.</h2><p>Orders are prepared in the order they arrive.</p></div><span className="mg-queue-count">{Math.max(queue.length, ...queue.map((order) => order.queuePosition ?? 0))}<small>in line</small></span></div><div className="mg-queue-progress">{queue.slice(0, 6).map((order, index) => <div className={`mg-queue-node ${queuePosition(order) === 1 ? "first" : ""}`} key={order.id}><span>{queuePosition(order) === 1 ? <Clock3 size={15} /> : queuePosition(order)}</span><small>{queuePosition(order) === 1 ? "Up next" : `#${order.orderNumber}`}</small></div>)}</div></Panel> : null}
      <Panel><PanelHeading title="Order history" hint="The latest activity at this restaurant." />{orders.length ? <div className="mg-order-list">{orders.map((order) => <OrderCard key={order.id} order={order} menu={currentItems} isQueueHead={queuePosition(order) === 1} queuePosition={queuePosition(order) || undefined} canManageOrders={canManageOrders} canRequestRefund={canRequestRefund} onAdvance={() => onAdvance(order.id)} onCancel={() => onCancel(order.id)} onRequestRefund={onRequestRefund} onOrderEdit={(updated) => { onOrderEdit(updated); setPaymentVersion((version) => version + 1); }} />)}</div> : <div className="mg-empty"><span>⌑</span><strong>No orders just yet</strong><small>Explore the menu and place your first order.</small></div>}</Panel>
      <OrderPayments restaurantId={restaurantId} orders={orders} canManage={canManageOrders} revision={paymentVersion} />
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-queue-rule"><Check size={17} /><div><strong>FIFO ordering is on</strong><small>The kitchen can only advance the oldest active online order. Your queue position moves as orders are completed.</small></div></Panel> : null}
    </div><div className="mg-order-cart-column">{canSelectCustomer ? <CheckoutCustomer value={customerId} onChange={setCustomerId} /> : null}{canRequestRefund ? <div className="mg-gift-card-checkout"><label>Gift card code<input value={giftCardCode} onChange={(event) => { setGiftCardCode(event.target.value); setGiftCardCredit(0); setGiftCardNotice(""); }} placeholder="MISE-XXXX-XXXX-XXXX" autoComplete="off" /></label><button type="button" className="mg-btn mg-btn-ghost" onClick={() => void applyGiftCard()} disabled={checkingGiftCard || !giftCardCode.trim() || cartTotal <= 0}>{checkingGiftCard ? "Checking…" : giftCardCredit ? "Applied" : "Apply code"}</button>{giftCardNotice ? <small role={giftCardCredit ? "status" : "alert"}>{giftCardNotice}</small> : null}</div> : null}<label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><span>Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as "CASH" | "CARD" | "UPI")}><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option></select></label><CartPanel items={currentItems} cart={state.cart} onAdd={onAdd} onRemove={onRemove} total={cartTotal} giftCardCredit={giftCardCredit} checkoutLabel="Place my order" onCheckout={() => void checkout()} checkoutBusy={checkoutBusy} orderType={state.orderType} hasActiveReservation={Boolean(state.activeReservationId)} /><div className="mg-order-help"><span>✦</span><div><strong>Need a hand?</strong><small>Ask our team and we’ll be happy to help.</small></div></div></div></div>
  </div>;
}

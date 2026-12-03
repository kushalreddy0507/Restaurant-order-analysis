"use client";

import { ArrowRight, Bike, Check, Clock3, PackageCheck, ShoppingBag, Truck, Utensils } from "lucide-react";
import type { ManagementState, MenuItem, Order, OrderStatus } from "@/lib/management/model";
import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from "@/lib/management/model";
import { activeOnlineOrders, currency } from "@/lib/management/analytics";
import { CartPanel } from "./MenuSection";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";

const TONE: Record<OrderStatus, "neutral" | "green" | "amber" | "blue" | "red" | "purple"> = {
  PLACED: "amber", PREPARING: "blue", READY: "purple", DELIVERED: "green", SERVED: "green", CANCELLED: "red",
};

function OrderCard({ order, isQueueHead, queuePosition, onAdvance, onCancel }: { order: Order; isQueueHead: boolean; queuePosition?: number; onAdvance: () => void; onCancel: () => void }) {
  const isOnline = order.type !== "DINE_IN";
  const nextLabel = order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : order.type === "DINE_IN" ? "Mark served" : "Mark delivered";
  return <article className="mg-order-card"><div className="mg-order-card-top"><div className="mg-order-number"><span className="mg-order-type-icon">{order.type === "DINE_IN" ? <Utensils size={16} /> : order.type === "TAKEAWAY" ? <ShoppingBag size={16} /> : <Bike size={16} />}</span><div><strong>#{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {order.customerName || "Guest"}</small></div></div><div className="mg-order-badges">{isOnline && queuePosition ? <span className="mg-queue-badge">Queue #{queuePosition}</span> : null}<StatusPill tone={TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</StatusPill></div></div>
    <div className="mg-order-meta"><span>{ORDER_TYPE_LABEL[order.type]}{order.tableId ? ` · Table ${order.tableId.slice(-3)}` : ""}</span><strong>{currency(order.items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0))}</strong></div>
    <div className="mg-order-lines">{order.items.map((line) => <div key={line.id}><span>{line.quantity} × {line.name}{line.refundedQuantity ? <small> · {line.refundedQuantity} refunded</small> : null}</span><span>{currency(line.quantity * line.unitPrice)}</span></div>)}</div>
    {isOnline && isQueueHead && !["DELIVERED", "CANCELLED", "SERVED"].includes(order.status) ? <div className="mg-order-actions"><span><Clock3 size={14} /> First in the kitchen queue</span><button className="mg-btn mg-btn-dark" onClick={onAdvance}>{nextLabel}<ArrowRight size={14} /></button></div> : null}
    {!isOnline && ["PLACED", "PREPARING", "READY"].includes(order.status) ? <div className="mg-order-actions"><span><Utensils size={14} /> Table {order.tableId?.slice(-3) ?? "service"}</span><button className="mg-btn mg-btn-ghost" onClick={onAdvance}>{order.status === "PLACED" ? "Start preparing" : order.status === "PREPARING" ? "Mark ready" : "Mark served"}</button></div> : null}
    {["PLACED", "PREPARING", "READY"].includes(order.status) ? <button className="mg-cancel-order" onClick={onCancel}>Cancel order</button> : null}
  </article>;
}

export function OrdersSection({ restaurantId, state, currentItems, cartTotal, onAdd, onRemove, onCheckout, onAdvance, onCancel }: {
  restaurantId: string;
  state: ManagementState;
  currentItems: MenuItem[];
  cartTotal: number;
  onAdd: (item: MenuItem) => void;
  onRemove: (itemId: string) => void;
  onCheckout: () => void;
  onAdvance: (orderId: string) => void;
  onCancel: (orderId: string) => void;
}) {
  const orders = state.orders.filter((order) => order.restaurantId === restaurantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const queue = activeOnlineOrders(state, restaurantId);
  const queuePosition = (id: string) => queue.findIndex((order) => order.id === id) + 1;
  return <div className="mg-content-page">
    <div className="mg-page-heading"><div><span className="mg-kicker">FROM YOUR TABLE TO THE KITCHEN</span><h1>My orders</h1><p>Your current order, live kitchen queue, and everything you’ve ordered before.</p></div><span className="mg-result-count"><PackageCheck size={14} /> {orders.length} orders</span></div>
    <div className="mg-orders-layout"><div className="mg-orders-main">
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-kitchen-queue"><div className="mg-queue-heading"><div><span className="mg-kicker">LIVE KITCHEN QUEUE</span><h2>We’ve got your order.</h2><p>Orders are prepared in the order they arrive.</p></div><span className="mg-queue-count">{queue.length}<small>in line</small></span></div><div className="mg-queue-progress">{queue.slice(0, 6).map((order, index) => <div className={`mg-queue-node ${index === 0 ? "first" : ""}`} key={order.id}><span>{index === 0 ? <Clock3 size={15} /> : index + 1}</span><small>{index === 0 ? "Up next" : `#${order.orderNumber}`}</small></div>)}</div></Panel> : null}
      <Panel><PanelHeading title="Order history" hint="The latest activity at this restaurant." />{orders.length ? <div className="mg-order-list">{orders.map((order) => <OrderCard key={order.id} order={order} isQueueHead={queue[0]?.id === order.id} queuePosition={queuePosition(order.id) || undefined} onAdvance={() => onAdvance(order.id)} onCancel={() => onCancel(order.id)} />)}</div> : <div className="mg-empty"><span>⌑</span><strong>No orders just yet</strong><small>Explore the menu and place your first order.</small></div>}</Panel>
      {state.orderType !== "DINE_IN" && queue.length ? <Panel className="mg-queue-rule"><Check size={17} /><div><strong>FIFO ordering is on</strong><small>The kitchen can only advance the oldest active online order. Your queue position moves as orders are completed.</small></div></Panel> : null}
    </div><div className="mg-order-cart-column"><CartPanel items={currentItems} cart={state.cart} onAdd={onAdd} onRemove={onRemove} total={cartTotal} onCheckout={onCheckout} orderType={state.orderType} hasActiveReservation={Boolean(state.activeReservationId)} /><div className="mg-order-help"><span>✦</span><div><strong>Need a hand?</strong><small>Ask our team and we’ll be happy to help.</small></div></div></div></div>
  </div>;
}

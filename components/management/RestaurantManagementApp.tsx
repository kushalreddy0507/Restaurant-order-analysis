"use client";

import { useEffect, useMemo, useState } from "react";
import { CircleCheck, LoaderCircle } from "lucide-react";
import type { AppSection, ManagementState, MenuItem, Order, OrderLine, OrderStatus, OrderType, Reservation } from "@/lib/management/model";
import { RESTAURANT_TABLES } from "@/lib/management/model";
import { activeOnlineOrders, dateKey, getCustomerRankings, type DateRange } from "@/lib/management/analytics";
import { getAvailableTables } from "@/lib/management/reservations";
import { createInitialState, RESTAURANTS, SAMPLE_DATASET_ROWS } from "@/lib/management/sample-data";
import { BookingSection } from "./BookingSection";
import { DashboardSection } from "./DashboardSection";
import { ManagementShell } from "./ManagementShell";
import { MenuSection } from "./MenuSection";
import { OrdersSection } from "./OrdersSection";
import { ModePicker, RestaurantPicker } from "./StartScreens";

const STORAGE_KEY = "mise-restaurant-management-v1";

function newId(prefix: string) {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 7).toUpperCase() : Math.random().toString(36).slice(2, 9).toUpperCase();
  return `${prefix}-${random}`;
}

function initialRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 13);
  return { from: dateKey(start), to: dateKey(end), type: "ALL" as DateRange["type"] };
}

export default function RestaurantManagementApp() {
  const [state, setState] = useState<ManagementState | null>(null);
  const [ready, setReady] = useState(false);
  const [section, setSection] = useState<AppSection>("menu");
  const [dashboardRange, setDashboardRange] = useState(initialRange);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ManagementState;
        if (Array.isArray(parsed.menuItems) && Array.isArray(parsed.orders) && Array.isArray(parsed.reservations)) setState(parsed);
        else setState(createInitialState());
      } else setState(createInitialState());
    } catch {
      setState(createInitialState());
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready && state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [ready, state]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const restaurant = state?.selectedRestaurantId ? RESTAURANTS.find((item) => item.id === state.selectedRestaurantId) ?? null : null;
  const restaurantItems = useMemo(() => state && restaurant ? state.menuItems.filter((item) => item.restaurantId === restaurant.id && (restaurant.hasBar || !item.isBar)) : [], [state, restaurant]);
  const restaurantOrders = useMemo(() => state && restaurant ? state.orders.filter((order) => order.restaurantId === restaurant.id) : [], [state, restaurant]);
  const cartTotal = restaurantItems.reduce((sum, item) => sum + item.price * (state?.cart[item.id] ?? 0), 0);
  const activeReservation = state?.activeReservationId ? state.reservations.find((reservation) => reservation.id === state.activeReservationId && reservation.restaurantId === restaurant?.id && reservation.status !== "CANCELLED") : null;
  const soldCounts = useMemo(() => state && restaurant ? getCustomerRankings(state, restaurant.id) : new Map<string, number>(), [state, restaurant]);

  function updateState(updater: (current: ManagementState) => ManagementState) {
    setState((current) => current ? updater(current) : current);
  }

  function chooseRestaurant(id: string) {
    updateState((current) => ({ ...current, selectedRestaurantId: id, orderType: null, activeReservationId: null, cart: {} }));
    setSection("menu");
  }

  function chooseOrderType(type: OrderType) {
    updateState((current) => ({ ...current, orderType: type, activeReservationId: null }));
    setSection(type === "DINE_IN" ? "reservation" : "menu");
  }

  function changeRestaurant() {
    updateState((current) => ({ ...current, selectedRestaurantId: null, orderType: null, activeReservationId: null, cart: {} }));
    setSection("menu");
  }

  function toggleFavourite(itemId: string) {
    updateState((current) => ({ ...current, favourites: current.favourites.includes(itemId) ? current.favourites.filter((id) => id !== itemId) : [...current.favourites, itemId] }));
  }

  function addToCart(item: MenuItem) {
    updateState((current) => {
      const currentItem = current.menuItems.find((candidate) => candidate.id === item.id);
      const quantity = current.cart[item.id] ?? 0;
      if (!currentItem || currentItem.stockQuantity <= quantity) {
        setFeedback(`${item.name} doesn’t have more stock available.`);
        return current;
      }
      return { ...current, cart: { ...current.cart, [item.id]: quantity + 1 } };
    });
  }

  function removeFromCart(itemId: string) {
    updateState((current) => {
      const quantity = current.cart[itemId] ?? 0;
      if (quantity <= 1) {
        const cart = { ...current.cart };
        delete cart[itemId];
        return { ...current, cart };
      }
      return { ...current, cart: { ...current.cart, [itemId]: quantity - 1 } };
    });
  }

  function reserveTable(input: { id?: string; guestName: string; partySize: number; date: string; time: string; tableId: string }) {
    if (!state || !restaurant) return;
    const available = getAvailableTables(RESTAURANT_TABLES, state.reservations, restaurant.id, input.date, input.time, input.partySize, input.id);
    if (!available.some((table) => table.id === input.tableId)) {
      setFeedback("That table was just booked. Please choose another available table.");
      return;
    }
    updateState((current) => {
      const existing = input.id ? current.reservations.find((reservation) => reservation.id === input.id) : undefined;
      const next: Reservation = {
        id: existing?.id ?? newId("BK"),
        restaurantId: restaurant.id,
        guestName: input.guestName,
        partySize: input.partySize,
        date: input.date,
        time: input.time,
        tableId: input.tableId,
        status: existing?.status === "OCCUPIED" ? "OCCUPIED" : "RESERVED",
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      return { ...current, reservations: existing ? current.reservations.map((reservation) => reservation.id === existing.id ? next : reservation) : [next, ...current.reservations], activeReservationId: next.id };
    });
    setFeedback(input.id ? "Reservation updated." : "Reservation confirmed. Your booking ID is ready.");
  }

  function cancelReservation(id: string) {
    updateState((current) => ({ ...current, reservations: current.reservations.map((reservation) => reservation.id === id ? { ...reservation, status: "CANCELLED" } : reservation), activeReservationId: current.activeReservationId === id ? null : current.activeReservationId }));
    setFeedback("Reservation cancelled. The table is available again.");
  }

  function seatReservation(id: string) {
    updateState((current) => ({ ...current, reservations: current.reservations.map((reservation) => reservation.id === id ? { ...reservation, status: "OCCUPIED" } : reservation), activeReservationId: id }));
    setFeedback("Guest checked in. Table status is now occupied.");
  }

  function placeOrder() {
    if (!state || !restaurant || !state.orderType) return;
    if (state.orderType === "DINE_IN" && !activeReservation) {
      setSection("reservation");
      setFeedback("Reserve a table before placing a dine-in order.");
      return;
    }
    const entries = Object.entries(state.cart).filter(([, quantity]) => quantity > 0);
    if (!entries.length) return;
    const missing = entries.find(([itemId, quantity]) => (state.menuItems.find((item) => item.id === itemId)?.stockQuantity ?? 0) < quantity);
    if (missing) {
      setFeedback("Your cart has an item that just sold out. Update the quantity and try again.");
      return;
    }
    const orderItems: OrderLine[] = entries.map(([itemId, quantity]) => {
      const item = state.menuItems.find((candidate) => candidate.id === itemId)!;
      return { id: newId("LI"), menuItemId: item.id, name: item.name, category: item.category, quantity, refundedQuantity: 0, unitPrice: item.price, unitCost: item.costPrice };
    });
    const sequence = Math.max(5100, ...state.orders.map((order) => Number(order.orderNumber) || 0)) + 1;
    const order: Order = {
      id: newId("ORD"), orderNumber: String(sequence), restaurantId: restaurant.id,
      type: state.orderType, status: "PLACED", createdAt: new Date().toISOString(), customerName: activeReservation?.guestName ?? "Online guest",
      tableId: state.orderType === "DINE_IN" ? activeReservation?.tableId : undefined,
      reservationId: activeReservation?.id,
      items: orderItems,
    };
    updateState((current) => ({
      ...current,
      orders: [order, ...current.orders],
      menuItems: current.menuItems.map((item) => ({ ...item, stockQuantity: item.stockQuantity - (current.cart[item.id] ?? 0) })),
      cart: {},
    }));
    setSection("orders");
    setFeedback(`${state.orderType === "DINE_IN" ? "Order sent to the kitchen" : "Order placed"} · #${order.orderNumber}`);
  }

  function cancelOrder(orderId: string) {
    updateState((current) => {
      const target = current.orders.find((order) => order.id === orderId);
      if (!target || !["PLACED", "PREPARING", "READY"].includes(target.status)) return current;
      const restore = new Map<string, number>();
      for (const line of target.items) restore.set(line.menuItemId, (restore.get(line.menuItemId) ?? 0) + line.quantity - line.refundedQuantity);
      return {
        ...current,
        orders: current.orders.map((order) => order.id === orderId ? { ...order, status: "CANCELLED" } : order),
        menuItems: current.menuItems.map((item) => ({ ...item, stockQuantity: item.stockQuantity + (restore.get(item.id) ?? 0) })),
      };
    });
    setFeedback("Order cancelled and stock restored.");
  }

  function advanceOrder(orderId: string) {
    if (!state) return;
    const requested = state.orders.find((order) => order.id === orderId);
    if (!requested) return;
    if (requested.type !== "DINE_IN") {
      const queue = activeOnlineOrders(state, requested.restaurantId);
      if (queue[0]?.id !== orderId) {
        setFeedback("To keep the kitchen FIFO, advance the oldest active online order first.");
        return;
      }
    }
    const next: Record<OrderStatus, OrderStatus> = { PLACED: "PREPARING", PREPARING: "READY", READY: requested.type === "DINE_IN" ? "SERVED" : "DELIVERED", DELIVERED: "DELIVERED", SERVED: "SERVED", CANCELLED: "CANCELLED" };
    const nextStatus = next[requested.status];
    if (nextStatus === requested.status) return;
    updateState((current) => ({ ...current, orders: current.orders.map((order) => order.id === orderId ? { ...order, status: nextStatus } : order) }));
    setFeedback(`Order #${requested.orderNumber} moved to ${nextStatus.toLowerCase()}.`);
  }

  function refundOneUnit(menuItemId: string) {
    if (!state || !restaurant) return;
    let changed = false;
    updateState((current) => {
      const candidates = current.orders.filter((order) => order.restaurantId === restaurant.id && order.status !== "CANCELLED").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      let targetOrderId = "";
      let targetLineId = "";
      for (const order of candidates) {
        const line = order.items.find((item) => item.menuItemId === menuItemId && item.refundedQuantity < item.quantity);
        if (line) { targetOrderId = order.id; targetLineId = line.id; break; }
      }
      if (!targetOrderId) return current;
      changed = true;
      return {
        ...current,
        orders: current.orders.map((order) => order.id !== targetOrderId ? order : { ...order, items: order.items.map((line) => line.id === targetLineId ? { ...line, refundedQuantity: line.refundedQuantity + 1 } : line) }),
        menuItems: current.menuItems.map((item) => item.id === menuItemId ? { ...item, stockQuantity: item.stockQuantity + 1 } : item),
      };
    });
    setFeedback(changed ? "One unit refunded. The refund is included in net sales and stock has been restored." : "There are no sold units left to refund for this dish.");
  }

  function resetDemo() {
    const fresh = createInitialState();
    fresh.selectedRestaurantId = restaurant?.id ?? null;
    fresh.orderType = state?.orderType ?? null;
    setState(fresh);
    window.localStorage.removeItem(STORAGE_KEY);
    setSection("dashboard");
    setFeedback("Demo data reset. All sample orders, reservations, and stock are restored.");
  }

  function downloadDataset() {
    const headers = Object.keys(SAMPLE_DATASET_ROWS[0]);
    const csv = [headers.join(","), ...SAMPLE_DATASET_ROWS.map((row) => headers.map((header) => {
      const value = String((row as Record<string, string | number | boolean>)[header] ?? "");
      return `"${value.replaceAll('"', '""')}"`;
    }).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "restaurant-management-sample-data.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setFeedback(`${SAMPLE_DATASET_ROWS.length} sample menu rows downloaded as CSV.`);
  }

  if (!ready || !state) return <div className="mg-loading"><LoaderCircle size={25} /><span>Setting the table…</span></div>;
  if (!restaurant) return <RestaurantPicker restaurants={RESTAURANTS} onChoose={(choice) => chooseRestaurant(choice.id)} />;
  if (!state.orderType) return <ModePicker restaurant={restaurant} onBack={changeRestaurant} onChoose={chooseOrderType} />;

  const tableReservation = activeReservation ? `${activeReservation.id} · ${activeReservation.time}` : undefined;
  const viewForSection = section === "customer-favourites" ? "customer-favourites" : section === "specials" ? "specials" : section === "my-favourites" ? "my-favourites" : "menu";

  return <ManagementShell restaurant={restaurant} orderType={state.orderType} activeSection={section} cartCount={Object.values(state.cart).reduce((sum, count) => sum + count, 0)} onSection={setSection} onChangeRestaurant={changeRestaurant} reservationLabel={tableReservation}>
    {section === "reservation" ? <BookingSection restaurantId={restaurant.id} tables={RESTAURANT_TABLES} reservations={state.reservations} activeReservationId={state.activeReservationId} onReserve={reserveTable} onCancel={cancelReservation} onSeat={seatReservation} onContinue={() => setSection("menu")} /> : null}
    {["menu", "customer-favourites", "specials", "my-favourites"].includes(section) ? <MenuSection items={restaurantItems} view={viewForSection} soldCounts={soldCounts} favourites={state.favourites} onToggleFavourite={toggleFavourite} onAdd={addToCart} hasBar={restaurant.hasBar} cart={state.cart} onRemove={removeFromCart} cartTotal={cartTotal} onCheckout={placeOrder} orderType={state.orderType} hasActiveReservation={Boolean(activeReservation)} /> : null}
    {section === "orders" ? <OrdersSection restaurantId={restaurant.id} state={state} currentItems={restaurantItems} cartTotal={cartTotal} onAdd={addToCart} onRemove={removeFromCart} onCheckout={placeOrder} onAdvance={advanceOrder} onCancel={cancelOrder} /> : null}
    {section === "dashboard" ? <DashboardSection state={state} restaurantId={restaurant.id} range={dashboardRange} onRange={setDashboardRange} onRefund={refundOneUnit} onReset={resetDemo} onDownload={downloadDataset} /> : null}
    {feedback ? <div className="mg-toast"><CircleCheck size={17} /><span>{feedback}</span><button onClick={() => setFeedback("")} aria-label="Dismiss notification">×</button></div> : null}
  </ManagementShell>;
}

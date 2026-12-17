"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, LoaderCircle, RefreshCw } from "lucide-react";
import type { AppSection, ManagementState, MenuItem, Order, OrderLine, OrderStatus, OrderType, Reservation, RestaurantTable, Restaurant } from "@/lib/management/model";
import { activeOnlineOrders, dateKey, type DateRange } from "@/lib/management/analytics";
import { apiClient, apiErrorMessage, getApiBaseUrl } from "@/lib/management/api-client";
import { useAuth } from "@/components/auth/AuthContext";
import { RoleRoute } from "@/components/auth/RoleRoute";
import { BookingSection } from "./BookingSection";
import type { DashboardApiData } from "./DashboardSection";
import { ManagementShell } from "./ManagementShell";
import { CustomerWelcome } from "./CustomerWelcome";
import { MenuSection } from "./MenuSection";
import { OrdersSection } from "./OrdersSection";
import { RecipeSuggestionsSection } from "./RecipeSuggestionsSection";
import { ModePicker, RestaurantPicker, type RestaurantLoadStatus } from "./StartScreens";
import { StudioAnalytics } from "./StudioAnalytics";

const STORAGE_KEY = "mise-restaurant-session-v1";
const DashboardSection = dynamic(() => import("./DashboardSection").then((module) => module.DashboardSection), {
  loading: () => <div className="mg-loading" role="status"><LoaderCircle size={18} /> Loading dashboard…</div>,
});

function initialRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 13);
  return { from: dateKey(start), to: dateKey(end), type: "ALL" as DateRange["type"] };
}

type RefundRequest = { id: string; orderNumber: number; restaurant?: { slug: string; name: string }; requestedBy: { name: string; email: string }; reason: string; status: string; amount: number; createdAt: string; items: Array<{ name: string; quantity: number; amount: number }> };

type WorkspaceData = {
  restaurants?: Restaurant[];
  selectedRestaurantId: string | null;
  menuItems: MenuItem[];
  tables: RestaurantTable[];
  orders: Order[];
  reservations: Reservation[];
  favourites: string[];
  events?: { stream: boolean };
};

export default function RestaurantManagementApp() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<ManagementState | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [dashboardData, setDashboardData] = useState<DashboardApiData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardRefresh, setDashboardRefresh] = useState(0);
  const [placingOrder, setPlacingOrder] = useState(false);
  const dashboardRefundsLoaded = useRef(false);
  const lastDashboardRefresh = useRef(0);
  const restaurantLoadId = useRef(0);
  const [rankedRestaurantId, setRankedRestaurantId] = useState<string | null>(null);
  const [rankedItems, setRankedItems] = useState<Array<{ id: string; orderCount: number }>>([]);
  const [specialRestaurantId, setSpecialRestaurantId] = useState<string | null>(null);
  const [specialItemIds, setSpecialItemIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [welcomeResolved, setWelcomeResolved] = useState(false);
  const [welcomeUserId, setWelcomeUserId] = useState<string | null>(null);
  const [showCustomerWelcome, setShowCustomerWelcome] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [restaurantLoad, setRestaurantLoad] = useState<{ restaurant: Restaurant; state: RestaurantLoadStatus } | null>(null);
  const [liveEventsEnabled, setLiveEventsEnabled] = useState(true);
  const [section, setSection] = useState<AppSection>("menu");
  const [menuQuery, setMenuQuery] = useState("");
  const [dashboardRange, setDashboardRange] = useState(initialRange);
  const [feedback, setFeedback] = useState("");

  const getOrderList = useCallback(async (restaurantId?: string) => {
    const endpoint = user?.role === "CUSTOMER" ? "/orders/me" : "/orders";
    const { data } = await apiClient.get<{ orders: Order[] }>(endpoint, { params: { limit: 100, ...(restaurantId ? { restaurantId } : {}) } });
    return data.orders;
  }, [user?.role]);

  const refreshMenuItems = useCallback(async (restaurantId: string) => {
    const { data } = await apiClient.get<{ items: MenuItem[] }>(`/restaurants/${restaurantId}/menu`, { params: { limit: 250 } });
    setState((current) => current?.selectedRestaurantId === restaurantId ? {
      ...current,
      menuItems: [...current.menuItems.filter((item) => item.restaurantId !== restaurantId), ...data.items],
    } : current);
  }, []);

  const refreshOrders = useCallback(async (restaurantId: string) => {
    const orders = await getOrderList(restaurantId);
    setState((current) => current ? {
      ...current,
      orders: [...current.orders.filter((order) => order.restaurantId !== restaurantId), ...orders],
    } : current);
    setDashboardRefresh((version) => version + 1);
  }, [getOrderList]);

  const loadData = useCallback(async () => {
    const requestId = ++restaurantLoadId.current;
    setReady(false);
    setLoadError("");
    setRestaurantLoad(null);
    try {
      const saved = typeof window !== "undefined" ? JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as { selectedRestaurantId?: string; orderType?: OrderType } : {};
      const candidateId = saved.selectedRestaurantId || "";
      const { data } = await apiClient.get<WorkspaceData>("/workspace", { params: candidateId ? { restaurantId: candidateId } : undefined });
      if (requestId !== restaurantLoadId.current) return;
      const nextRestaurants = data.restaurants ?? [];
      const selectedId = data.selectedRestaurantId;
      const preferredReservation = selectedId ? data.reservations.find((reservation) => reservation.restaurantId === selectedId && ["RESERVED", "OCCUPIED"].includes(reservation.status)) : undefined;
      setRestaurants(nextRestaurants);
      setLiveEventsEnabled(data.events?.stream !== false);
      setState({
        menuItems: selectedId ? data.menuItems : [],
        orders: selectedId ? data.orders : [],
        reservations: selectedId ? data.reservations : [],
        favourites: selectedId ? data.favourites : [],
        cart: {},
        selectedRestaurantId: selectedId,
        orderType: selectedId ? saved.orderType ?? null : null,
        activeReservationId: preferredReservation?.id ?? null,
      });
      setTables(selectedId ? data.tables.map((table) => ({ ...table, restaurantId: selectedId })) : []);
      setSection(saved.orderType === "DINE_IN" && selectedId && !preferredReservation ? "reservation" : "menu");
    } catch (error) {
      if (requestId === restaurantLoadId.current) setLoadError(apiErrorMessage(error, "The restaurant service could not be reached."));
    } finally {
      if (requestId === restaurantLoadId.current) setReady(true);
    }
  }, []);

  useEffect(() => { if (user) void loadData(); }, [user?.id, user?.role, loadData]);

  useEffect(() => {
    if (!user) {
      setShowCustomerWelcome(false);
      setWelcomeResolved(true);
      setWelcomeUserId(null);
      return;
    }
    if (user.role !== "CUSTOMER") {
      setShowCustomerWelcome(false);
      setWelcomeResolved(true);
      setWelcomeUserId(null);
      return;
    }
    setShowCustomerWelcome(true);
    setWelcomeResolved(true);
    setWelcomeUserId(user.id);
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (ready && state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ selectedRestaurantId: state.selectedRestaurantId, orderType: state.orderType }));
  }, [ready, state?.selectedRestaurantId, state?.orderType]);

  useEffect(() => {
    if (!user || !state?.selectedRestaurantId) return;
    const restaurantId = state.selectedRestaurantId;
    if (!liveEventsEnabled) {
      const pollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") void refreshOrders(restaurantId);
      }, 30_000);
      return () => window.clearInterval(pollTimer);
    }
    let stream: EventSource | null = null;
    let pollTimer: number | null = null;
    let renewalTimer: number | null = null;
    let stopped = false;
    const connect = async () => {
      try {
        const { data } = await apiClient.post<{ token: string; stream?: boolean }>("/events/token", { restaurantId });
        if (stopped) return;
        if (data.stream === false) {
          setLiveEventsEnabled(false);
          if (pollTimer === null) {
            pollTimer = window.setInterval(() => {
              if (document.visibilityState === "visible") void refreshOrders(restaurantId);
            }, 30_000);
          }
          return;
        }
        const base = getApiBaseUrl();
        stream?.close();
        stream = new EventSource(`${base}/events/stream?token=${encodeURIComponent(data.token)}`, { withCredentials: true });
        stream.addEventListener("order", () => { void refreshOrders(restaurantId); });
        if (renewalTimer === null) {
          renewalTimer = window.setInterval(() => { stream?.close(); void connect(); }, 45_000);
        }
      } catch { /* The app remains usable if a live event stream is unavailable. */ }
    };
    void connect();
    return () => {
      stopped = true;
      if (renewalTimer !== null) window.clearInterval(renewalTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      stream?.close();
    };
  }, [user?.id, state?.selectedRestaurantId, liveEventsEnabled, refreshOrders]);

  const restaurant = state?.selectedRestaurantId ? restaurants.find((item) => item.id === state.selectedRestaurantId) ?? null : null;
  const restaurantItems = useMemo(() => state?.menuItems && restaurant ? state.menuItems.filter((item) => item.restaurantId === restaurant.id && (restaurant.hasBar || !item.isBar)) : [], [state?.menuItems, restaurant]);
  const restaurantOrders = useMemo(() => state?.orders && restaurant ? state.orders.filter((order) => order.restaurantId === restaurant.id) : [], [state?.orders, restaurant]);
  const cartTotal = useMemo(() => restaurantItems.reduce((sum, item) => sum + item.price * (state?.cart[item.id] ?? 0), 0), [restaurantItems, state?.cart]);
  const activeReservation = state?.activeReservationId ? state.reservations.find((reservation) => reservation.id === state.activeReservationId && reservation.restaurantId === restaurant?.id && ["RESERVED", "OCCUPIED"].includes(reservation.status)) ?? null : null;
  const soldCounts = useMemo(() => {
    if (!restaurant) return new Map<string, number>();
    const sold = new Map<string, number>();
    for (const order of restaurantOrders) {
      if (order.status === "CANCELLED") continue;
      for (const line of order.items) sold.set(line.menuItemId, (sold.get(line.menuItemId) ?? 0) + line.quantity - line.refundedQuantity);
    }
    return sold;
  }, [restaurantOrders, restaurant]);
  const menuSoldCounts = useMemo(() => rankedRestaurantId === restaurant?.id ? new Map(rankedItems.map((item) => [item.id, item.orderCount])) : soldCounts, [rankedRestaurantId, rankedItems, restaurant?.id, soldCounts]);
  const customerFavouriteIds = rankedRestaurantId === restaurant?.id ? rankedItems.map((item) => item.id) : undefined;
  const visibleSpecialItemIds = specialRestaurantId === restaurant?.id ? specialItemIds : undefined;
  const isStaff = user?.role !== "CUSTOMER";
  const isAdmin = user?.role === "ADMIN";
  const canManageStudio = isAdmin || user?.role === "MANAGER";

  useEffect(() => {
    if (!restaurant || (section !== "customer-favourites" && section !== "specials")) return;
    let active = true;
    if (section === "customer-favourites") {
      apiClient.get<{ items: Array<{ id: string; orderCount: number }> }>("/menu/favourites-by-customers", { params: { restaurantId: restaurant.id } })
        .then(({ data }) => { if (active) { setRankedRestaurantId(restaurant.id); setRankedItems(data.items.map((item) => ({ id: item.id, orderCount: item.orderCount }))); } })
        .catch(() => { if (active) { setRankedRestaurantId(restaurant.id); setRankedItems([]); } });
    } else {
      apiClient.get<{ items: Array<{ id: string }> }>("/menu/specials", { params: { restaurantId: restaurant.id } })
        .then(({ data }) => { if (active) { setSpecialRestaurantId(restaurant.id); setSpecialItemIds(data.items.map((item) => item.id)); } })
        .catch(() => { if (active) { setSpecialRestaurantId(restaurant.id); setSpecialItemIds([]); } });
    }
    return () => { active = false; };
  }, [restaurant?.id, section, dashboardRefresh]);

  useEffect(() => {
    if (!isAdmin || section !== "dashboard" || !restaurant) return;
    let active = true;
    setDashboardLoading(true);
    setDashboardError("");
    const refresh = dashboardRefresh > lastDashboardRefresh.current;
    lastDashboardRefresh.current = dashboardRefresh;
    const params = { restaurantId: restaurant.id, from: dashboardRange.from, to: dashboardRange.to, mode: dashboardRange.type };
    const refundsRequest = dashboardRefundsLoaded.current
      ? Promise.resolve(null)
      : apiClient.get<{ refunds: RefundRequest[] }>("/refunds", { params: { status: "REQUESTED", limit: 100 } }).catch(() => null);
    Promise.all([
      apiClient.get<DashboardApiData>("/analytics/dashboard", { params: { ...params, ...(refresh ? { refresh: 1 } : {}) } }),
      refundsRequest,
    ]).then(([dashboard, refunds]) => {
      if (!active) return;
      setDashboardData(dashboard.data);
      if (refunds) {
        setRefundRequests(refunds.data.refunds);
        dashboardRefundsLoaded.current = true;
      }
    }).catch((error) => {
      if (active) setDashboardError(apiErrorMessage(error, "Live analytics could not be loaded."));
    }).finally(() => {
      if (active) setDashboardLoading(false);
    });
    return () => { active = false; };
  }, [isAdmin, section, restaurant?.id, dashboardRange, dashboardRefresh]);

  function updateState(updater: (current: ManagementState) => ManagementState) {
    setState((current) => current ? updater(current) : current);
  }

  async function chooseRestaurant(choice: Restaurant) {
    const id = choice.id;
    const requestId = ++restaurantLoadId.current;
    setRestaurantLoad({ restaurant: choice, state: { status: "loading" } });
    try {
      const { data } = await apiClient.get<WorkspaceData>("/workspace", { params: { restaurantId: id, includeRestaurants: false } });
      if (requestId !== restaurantLoadId.current) return;
      if (data.selectedRestaurantId !== id) throw new Error("This restaurant is no longer available.");
      if (data.events) setLiveEventsEnabled(data.events.stream);
      updateState((current) => ({
        ...current,
        selectedRestaurantId: id,
        orderType: null,
        activeReservationId: null,
        cart: {},
        menuItems: data.menuItems,
        orders: data.orders,
        reservations: data.reservations,
        favourites: data.favourites,
      }));
      setTables(data.tables.map((table) => ({ ...table, restaurantId: id })));
      setSection("menu");
      setRestaurantLoad(null);
    } catch (error) {
      if (requestId !== restaurantLoadId.current) return;
      setRestaurantLoad({ restaurant: choice, state: { status: "error", message: apiErrorMessage(error, "Could not load the restaurant menu and tables.") } });
    }
  }

  function chooseOrderType(type: OrderType) {
    updateState((current) => ({ ...current, orderType: type, activeReservationId: null }));
    setSection(type === "DINE_IN" ? "reservation" : "menu");
  }

  function changeSection(next: AppSection) {
    // Keep a recipe selection through the dine-in booking step.
    if (next !== section && !(section === "reservation" && next === "menu")) setMenuQuery("");
    setSection(next);
  }

  function changeRestaurant() {
    setMenuQuery("");
    restaurantLoadId.current += 1;
    setRestaurantLoad(null);
    updateState((current) => ({ ...current, selectedRestaurantId: null, orderType: null, activeReservationId: null, cart: {} }));
    setTables([]);
    setSection("menu");
    if (user?.role === "CUSTOMER") setShowCustomerWelcome(true);
  }

  function startCustomerVisit() {
    setMenuQuery("");
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ selectedRestaurantId: null, orderType: null }));
    restaurantLoadId.current += 1;
    setRestaurantLoad(null);
    updateState((current) => ({
      ...current,
      selectedRestaurantId: null,
      orderType: null,
      activeReservationId: null,
      cart: {},
      menuItems: [],
      orders: [],
      reservations: [],
      favourites: [],
    }));
    setTables([]);
    setSection("menu");
    setShowCustomerWelcome(false);
  }

  async function toggleFavourite(itemId: string) {
    if (!restaurant || !state) return;
    const wasFavourite = state.favourites.includes(itemId);
    updateState((current) => ({
      ...current,
      favourites: wasFavourite ? current.favourites.filter((id) => id !== itemId) : [...current.favourites, itemId],
    }));
    try {
      if (wasFavourite) await apiClient.delete(`/favourites/${itemId}`);
      else await apiClient.post("/favourites", { restaurantId: restaurant.id, menuItemId: itemId });
    } catch (error) {
      updateState((current) => ({
        ...current,
        favourites: wasFavourite
          ? current.favourites.includes(itemId) ? current.favourites : [...current.favourites, itemId]
          : current.favourites.filter((id) => id !== itemId),
      }));
      setFeedback(apiErrorMessage(error, "Could not update your favourites."));
    }
  }

  function addToCart(item: MenuItem) {
    updateState((current) => {
      const currentItem = current.menuItems.find((candidate) => candidate.id === item.id);
      const quantity = current.cart[item.id] ?? 0;
      if (!currentItem || currentItem.stockQuantity <= quantity) { setFeedback(`${item.name} doesn’t have more stock available.`); return current; }
      return { ...current, cart: { ...current.cart, [item.id]: quantity + 1 } };
    });
  }

  function removeFromCart(itemId: string) {
    updateState((current) => {
      const quantity = current.cart[itemId] ?? 0;
      if (quantity <= 1) { const cart = { ...current.cart }; delete cart[itemId]; return { ...current, cart }; }
      return { ...current, cart: { ...current.cart, [itemId]: quantity - 1 } };
    });
  }

  async function reserveTable(input: { id?: string; guestName: string; partySize: number; date: string; time: string; tableId: string }) {
    if (!restaurant) return false;
    try {
      const route = input.id ? `/reservations/${input.id}` : "/reservations";
      const payload = { restaurantId: restaurant.id, guestName: input.guestName, partySize: input.partySize, date: input.date, time: input.time, tableId: input.tableId };
      const { data } = input.id ? await apiClient.patch<{ reservation: Reservation }>(route, payload) : await apiClient.post<{ reservation: Reservation }>(route, payload);
      updateState((current) => ({ ...current, reservations: [data.reservation, ...current.reservations.filter((reservation) => reservation.id !== data.reservation.id)], activeReservationId: data.reservation.id }));
      setFeedback(`Reservation confirmed · ${data.reservation.bookingCode ?? data.reservation.id}`);
      return true;
    } catch (error) { setFeedback(apiErrorMessage(error, "The table could not be reserved.")); return false; }
  }

  async function cancelReservation(id: string) {
    try {
      await apiClient.delete(`/reservations/${id}`);
      updateState((current) => ({ ...current, reservations: current.reservations.map((reservation) => reservation.id === id ? { ...reservation, status: "CANCELLED" } : reservation), activeReservationId: current.activeReservationId === id ? null : current.activeReservationId }));
      setFeedback("Reservation cancelled. The table is available again.");
    } catch (error) { setFeedback(apiErrorMessage(error, "The reservation could not be cancelled.")); }
  }

  async function seatReservation(id: string) {
    try {
      const { data } = await apiClient.patch<{ reservation: Reservation }>(`/reservations/${id}`, { status: "OCCUPIED" });
      updateState((current) => ({ ...current, reservations: current.reservations.map((reservation) => reservation.id === id ? data.reservation : reservation), activeReservationId: id }));
      setFeedback("Guest checked in. Table status is now occupied.");
    } catch (error) { setFeedback(apiErrorMessage(error, "Could not seat this reservation.")); }
  }

  async function placeOrder(paymentMethod: "CASH" | "CARD" | "UPI" = "CASH", customerId?: string, giftCardCode?: string) {
    if (placingOrder || !state || !restaurant || !state.orderType) return false;
    if (state.orderType === "DINE_IN" && !activeReservation) { setSection("reservation"); setFeedback("Reserve a table before placing a dine-in order."); return false; }
    const entries = Object.entries(state.cart).filter(([, quantity]) => quantity > 0);
    if (!entries.length) return false;
    setPlacingOrder(true);
    try {
      const body = {
        restaurantId: restaurant.id,
        mode: state.orderType === "DINE_IN" ? "DINE_IN" : "ONLINE",
        ...(state.orderType === "DINE_IN" ? {} : { subtype: state.orderType }),
        ...(state.orderType === "DINE_IN" ? { tableId: activeReservation?.tableId, reservationId: activeReservation?.id } : {}),
        paymentMethod,
        ...(user?.role === "CUSTOMER" && giftCardCode ? { giftCardCode } : {}),
        ...(canManageStudio && customerId ? { customerId } : {}),
        items: entries.map(([menuItemId, quantity]) => ({ menuItemId, quantity })),
      };
      const { data } = await apiClient.post<{ order: Order }>("/orders", body);
      updateState((current) => {
        if (current.selectedRestaurantId !== restaurant.id) return current;
        const quantities = new Map(entries);
        return {
          ...current,
          orders: [data.order, ...current.orders.filter((order) => order.id !== data.order.id)],
          menuItems: current.menuItems.map((item) => quantities.has(item.id)
            ? { ...item, stockQuantity: Math.max(0, item.stockQuantity - (quantities.get(item.id) ?? 0)) }
            : item),
          cart: {},
        };
      });
      if (state.selectedRestaurantId === restaurant.id) setSection("orders");
      setFeedback(`${state.orderType === "DINE_IN" ? "Order sent to the kitchen" : "Order placed"} · #${data.order.orderNumber}${data.order.queuePosition ? ` · queue ${data.order.queuePosition}` : ""}`);
      setDashboardRefresh((version) => version + 1);
      return true;
    } catch (error) { setFeedback(apiErrorMessage(error, "Your order could not be placed.")); return false; }
    finally { setPlacingOrder(false); }
  }

  async function cancelOrder(orderId: string) {
    try {
      const { data } = await apiClient.patch<{ order: Order }>(`/orders/${orderId}/status`, { status: "CANCELLED" });
      updateState((current) => ({ ...current, orders: current.orders.map((order) => order.id === orderId ? data.order : order) }));
      setFeedback("Order cancelled and stock restored.");
      if (restaurant) await refreshMenuItems(restaurant.id);
      setDashboardRefresh((version) => version + 1);
    } catch (error) { setFeedback(apiErrorMessage(error, "This order could not be cancelled.")); }
  }

  function orderItemsSaved(order: Order) {
    updateState((current) => ({ ...current, orders: current.orders.map((existing) => existing.id === order.id ? { ...existing, ...order } : existing) }));
    setFeedback(`Order #${order.orderNumber} updated.`);
    setDashboardRefresh((version) => version + 1);
    void refreshMenuItems(order.restaurantId).catch((error) => setFeedback(apiErrorMessage(error, "Order saved. Menu stock could not be refreshed.")));
  }

  async function advanceOrder(orderId: string) {
    const requested = state?.orders.find((order) => order.id === orderId);
    if (!requested) return;
    const next: Record<OrderStatus, OrderStatus> = { PLACED: "PREPARING", PREPARING: "READY", READY: requested.type === "DINE_IN" ? "SERVED" : "DELIVERED", DELIVERED: "DELIVERED", SERVED: "SERVED", CANCELLED: "CANCELLED" };
    try {
      const { data } = await apiClient.patch<{ order: Order }>(`/orders/${orderId}/status`, { status: next[requested.status] });
      updateState((current) => ({ ...current, orders: current.orders.map((order) => order.id === orderId ? data.order : order) }));
      setFeedback(`Order #${requested.orderNumber} moved to ${next[requested.status].toLowerCase()}.`);
      setDashboardRefresh((version) => version + 1);
    } catch (error) { setFeedback(apiErrorMessage(error, "The order status could not be updated.")); }
  }

  async function requestRefund(orderId: string, orderItemId: string, reason: string) {
    try {
      await apiClient.post(`/orders/${orderId}/refund`, { reason, items: [{ orderItemId, quantity: 1 }] });
      setFeedback("Your refund request has been sent to the restaurant team.");
    } catch (error) { setFeedback(apiErrorMessage(error, "The refund request could not be submitted.")); }
  }

  async function refundOneUnit(menuItemId: string) {
    if (!isAdmin || !restaurant || !state) return;
    const candidates = state.orders.filter((order) => order.restaurantId === restaurant.id && ["SERVED", "DELIVERED", "COMPLETED"].includes(order.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const target = candidates.flatMap((order) => order.items.filter((item) => item.menuItemId === menuItemId && item.refundedQuantity < item.quantity).map((item) => ({ order, item })))[0];
    if (!target) { setFeedback("There are no eligible sold units to refund for this dish."); return; }
    try {
      const { data } = await apiClient.post<{ refund: { id: string } }>(`/orders/${target.order.id}/refund`, { reason: "Admin initiated item refund", items: [{ orderItemId: target.item.id, quantity: 1 }] });
      await apiClient.patch(`/refunds/${data.refund.id}`, { status: "APPROVED" });
      setFeedback("Refund approved. Net revenue and inventory have been updated.");
      await Promise.all([refreshMenuItems(restaurant.id), refreshOrders(restaurant.id)]);
    } catch (error) { setFeedback(apiErrorMessage(error, "The refund could not be completed.")); }
  }

  async function reviewRefund(id: string, status: "APPROVED" | "REJECTED") {
    try {
      await apiClient.patch(`/refunds/${id}`, { status });
      setRefundRequests((current) => current.filter((refund) => refund.id !== id));
      setFeedback(status === "APPROVED" ? "Refund approved and stock restored." : "Refund request declined.");
      if (status === "APPROVED" && restaurant) await Promise.all([refreshMenuItems(restaurant.id), refreshOrders(restaurant.id)]);
    } catch (error) { setFeedback(apiErrorMessage(error, "The refund decision could not be saved.")); }
  }

  async function downloadDataset() {
    const { SAMPLE_DATASET_ROWS } = await import("@/lib/management/sample-data");
    const headers = Object.keys(SAMPLE_DATASET_ROWS[0]);
    const csv = [headers.join(","), ...SAMPLE_DATASET_ROWS.map((row) => headers.map((header) => { const value = String((row as Record<string, string | number | boolean>)[header] ?? ""); return `"${value.replaceAll('"', '""')}"`; }).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "restaurant-management-sample-data.csv"; anchor.click(); URL.revokeObjectURL(url);
    setFeedback(`${SAMPLE_DATASET_ROWS.length} sample menu rows downloaded as CSV.`);
  }

  async function signOut() { await logout(); router.replace("/management/entry"); }

  if (user?.role === "CUSTOMER" && (!welcomeResolved || welcomeUserId !== user.id)) return <div className="mg-loading"><LoaderCircle size={25} /><span>Setting the table…</span></div>;
  if (user?.role === "CUSTOMER" && showCustomerWelcome) return <CustomerWelcome
    customerName={user.name}
    restaurants={restaurants}
    branchesLoading={!ready && !loadError}
    branchLoadError={loadError}
    onRetryBranches={() => void loadData()}
    onChooseRestaurant={startCustomerVisit}
    onSelectBranch={(choice, dish) => { setMenuQuery(dish ?? ""); setShowCustomerWelcome(false); void chooseRestaurant(choice); }}
    onLogout={() => void signOut()}
  />;
  if (!ready || !state) {
    if (loadError) return <div className="mg-loading"><div><span>{loadError}</span><button className="mg-btn mg-btn-primary" onClick={() => void loadData()}><RefreshCw size={14} /> Retry connection</button></div></div>;
    return <div className="mg-loading"><LoaderCircle size={25} /><span>Setting the table…</span></div>;
  }
  if (!restaurants.length && !canManageStudio) return <div className="mg-loading">No restaurants have been seeded. Ask an administrator to load the restaurant dataset.</div>;
  if (restaurantLoad) {
    const { restaurant: choice, state: loadStatus } = restaurantLoad;
    return <ModePicker
      restaurant={choice}
      onBack={changeRestaurant}
      canManageStudio={canManageStudio}
      state={loadStatus.status === "error" ? { ...loadStatus, onRetry: () => void chooseRestaurant(choice) } : loadStatus}
    />;
  }
  if (!restaurant) return <RestaurantPicker restaurants={restaurants} canManageStudio={canManageStudio} onChoose={(choice) => void chooseRestaurant(choice)} />;
  if (!state.orderType) return <ModePicker restaurant={restaurant} onBack={changeRestaurant} canManageStudio={canManageStudio} state={{ status: "ready", onChoose: chooseOrderType }} />;

  const tableReservation = activeReservation ? `${activeReservation.bookingCode ?? activeReservation.id} · ${activeReservation.time}` : undefined;
  const viewForSection = section === "customer-favourites" ? "customer-favourites" : section === "specials" ? "specials" : section === "my-favourites" ? "my-favourites" : "menu";

  return <ManagementShell restaurant={restaurant} orderType={state.orderType} activeSection={section} cartCount={Object.values(state.cart).reduce((sum, count) => sum + count, 0)} role={user!.role} userName={user!.name} onSection={changeSection} onChangeRestaurant={changeRestaurant} onLogout={() => void signOut()} reservationLabel={tableReservation}>
    {section === "reservation" ? <BookingSection restaurantId={restaurant.id} tables={tables} reservations={state.reservations} activeReservationId={state.activeReservationId} canManageReservations={isStaff} onReserve={reserveTable} onCancel={cancelReservation} onSeat={seatReservation} onContinue={() => setSection("menu")} /> : null}
    {["menu", "customer-favourites", "specials", "my-favourites"].includes(section) ? <MenuSection items={restaurantItems} query={menuQuery} setQuery={setMenuQuery} view={viewForSection} soldCounts={menuSoldCounts} favourites={state.favourites} onToggleFavourite={(itemId) => void toggleFavourite(itemId)} onAdd={addToCart} hasBar={restaurant.hasBar} cart={state.cart} onRemove={removeFromCart} cartTotal={cartTotal} onCheckout={() => setSection("orders")} checkoutBusy={placingOrder} orderType={state.orderType} hasActiveReservation={Boolean(activeReservation)} customerFavouriteIds={customerFavouriteIds} specialItemIds={visibleSpecialItemIds} isCustomer={user?.role === "CUSTOMER"} /> : null}
    {section === "orders" ? <OrdersSection key={restaurant.id} restaurantId={restaurant.id} state={state} currentItems={restaurantItems} cartTotal={cartTotal} canManageOrders={isStaff} canSelectCustomer={canManageStudio} canRequestRefund={user?.role === "CUSTOMER"} onAdd={addToCart} onRemove={removeFromCart} onCheckout={placeOrder} checkoutBusy={placingOrder} onAdvance={(id) => void advanceOrder(id)} onCancel={(id) => void cancelOrder(id)} onRequestRefund={(orderId, itemId, reason) => void requestRefund(orderId, itemId, reason)} onOrderEdit={orderItemsSaved} /> : null}
    {section === "recipe-suggestions" && canManageStudio ? <RoleRoute allow={["ADMIN", "MANAGER"]}><RecipeSuggestionsSection /></RoleRoute> : null}
    {section === "dashboard" && isAdmin ? <RoleRoute allow={["ADMIN"]}><DashboardSection state={state} restaurantId={restaurant.id} range={dashboardRange} onRange={setDashboardRange} onRefund={(itemId) => void refundOneUnit(itemId)} onDownload={downloadDataset} refundRequests={refundRequests} onReviewRefund={(id, status) => void reviewRefund(id, status)} apiData={dashboardData} analyticsLoading={dashboardLoading} analyticsError={dashboardError} /></RoleRoute> : null}
    {section === "studio-analytics" && canManageStudio ? <StudioAnalytics /> : null}
    {feedback ? <div className="mg-toast"><CircleCheck size={17} /><span>{feedback}</span><button onClick={() => setFeedback("")} aria-label="Dismiss notification">×</button></div> : null}
  </ManagementShell>;
}

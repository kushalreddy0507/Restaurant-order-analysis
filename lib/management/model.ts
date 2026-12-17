export type Restaurant = {
  id: string;
  name: string;
  city: string;
  hasBar: boolean;
  description: string;
  mark: string;
  tone: string;
};

export type MenuItem = {
  id: string;
  restaurantId: string;
  name: string;
  description?: string;
  category: string;
  price: number;
  costPrice: number;
  stockQuantity: number;
  openingStock: number;
  tags: string[];
  dietaryTags: string[];
  allergens: string[];
  allergenInfoVerified: boolean;
  isVeg: boolean;
  isBar: boolean;
  emoji: string;
};

export type OrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY";
export type OrderStatus = "PLACED" | "PREPARING" | "READY" | "DELIVERED" | "SERVED" | "CANCELLED";

export type OrderLine = {
  id: string;
  menuItemId: string;
  name: string;
  category: string;
  quantity: number;
  refundedQuantity: number;
  unitPrice: number;
  unitCost: number;
};

export type Order = {
  id: string;
  orderNumber: string;
  restaurantId: string;
  type: OrderType;
  status: OrderStatus;
  createdAt: string;
  customerName: string;
  tableId?: string;
  tableLabel?: string;
  reservationId?: string;
  queuePosition?: number;
  estimatedMinutes?: number;
  items: OrderLine[];
};

export type ReservationStatus = "RESERVED" | "OCCUPIED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export type Reservation = {
  id: string;
  bookingCode?: string;
  restaurantId: string;
  guestName: string;
  partySize: number;
  date: string;
  time: string;
  tableId: string;
  tableLabel?: string;
  status: ReservationStatus;
  createdAt: string;
};

export type RestaurantTable = {
  id: string;
  restaurantId: string;
  label: string;
  capacity: number;
};

export type ManagementState = {
  menuItems: MenuItem[];
  orders: Order[];
  reservations: Reservation[];
  favourites: string[];
  cart: Record<string, number>;
  selectedRestaurantId: string | null;
  orderType: OrderType | null;
  activeReservationId: string | null;
};

export type AppSection =
  | "menu"
  | "customer-favourites"
  | "specials"
  | "my-favourites"
  | "orders"
  | "recipe-suggestions"
  | "dashboard"
  | "studio-analytics"
  | "reservation";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  PREPARING: "Preparing",
  READY: "Ready",
  DELIVERED: "Delivered",
  SERVED: "Served",
  CANCELLED: "Cancelled",
};

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  DINE_IN: "Dine-in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
};

export const RESTAURANT_TABLES: RestaurantTable[] = [
  ...["R01", "R02", "R03", "R04"].flatMap((restaurantId) =>
    [2, 2, 2, 4, 4, 4, 4, 6, 6, 6, 8, 8].map((capacity, index) => ({
      id: `${restaurantId}-T${String(index + 1).padStart(2, "0")}`,
      restaurantId,
      label: `T${String(index + 1).padStart(2, "0")}`,
      capacity,
    }))
  ),
];

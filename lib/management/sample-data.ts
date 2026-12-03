import type { ManagementState, MenuItem, Order, OrderLine, Restaurant, Reservation } from "./model";
import SAMPLE_FIXTURE from "./sample-data.json";

export const RESTAURANTS = SAMPLE_FIXTURE.restaurants as Restaurant[];
export const SAMPLE_MENU = SAMPLE_FIXTURE.menuItems as MenuItem[];

function createSeedOrders(menuItems: MenuItem[]): Order[] {
  const orders: Order[] = [];
  let sequence = 4800;
  for (const restaurant of RESTAURANTS) {
    const menu = menuItems.filter((item) => item.restaurantId === restaurant.id);
    for (let index = 0; index < 18; index += 1) {
      const itemIndexes = [
        (index * 3 + 1) % menu.length,
        (index * 5 + 7) % menu.length,
        (index * 7 + 13) % menu.length,
      ];
      const uniqueIndexes = [...new Set(itemIndexes)];
      const items: OrderLine[] = uniqueIndexes.map((itemIndex, lineIndex) => {
        const item = menu[itemIndex];
        const quantity = 1 + ((index + lineIndex) % 3);
        const refundedQuantity = index === 4 && lineIndex === 0 ? 1 : 0;
        return {
          id: `seed-${restaurant.id}-${index}-${lineIndex}`,
          menuItemId: item.id,
          name: item.name,
          category: item.category,
          quantity,
          refundedQuantity: Math.min(refundedQuantity, quantity),
          unitPrice: item.price,
          unitCost: item.costPrice,
        };
      });
      const ageDays = index >= 16 ? 1 - (index - 16) : index + 2;
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - ageDays);
      createdAt.setHours(11 + ((index * 3) % 11), (index * 17) % 60, 0, 0);
      const type = index % 3 === 0 ? "DINE_IN" : index % 3 === 1 ? "TAKEAWAY" : "DELIVERY";
      const active = index >= 16 && type !== "DINE_IN";
      orders.push({
        id: `seed-order-${restaurant.id}-${index}`,
        orderNumber: String(sequence++),
        restaurantId: restaurant.id,
        type,
        status: active ? "PLACED" : type === "DINE_IN" ? "SERVED" : "DELIVERED",
        createdAt: createdAt.toISOString(),
        customerName: ["Aarav", "Ananya", "Kabir", "Meera", "Ishaan", "Diya"][index % 6],
        tableId: type === "DINE_IN" ? `${restaurant.id}-T${String((index % 12) + 1).padStart(2, "0")}` : undefined,
        items,
      });
    }
  }
  return orders;
}

function createSampleReservations(): Reservation[] {
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return [
    { id: "BK-HH42A", restaurantId: "R01", guestName: "Nisha Rao", partySize: 4, date, time: "19:00", tableId: "R01-T04", status: "RESERVED", createdAt: new Date().toISOString() },
    { id: "BK-HH31C", restaurantId: "R01", guestName: "Vikram Shah", partySize: 2, date, time: "13:00", tableId: "R01-T01", status: "OCCUPIED", createdAt: new Date().toISOString() },
    { id: "BK-SL82M", restaurantId: "R02", guestName: "Asha Kumar", partySize: 6, date, time: "20:00", tableId: "R02-T08", status: "RESERVED", createdAt: new Date().toISOString() },
  ];
}

export function createInitialState(): ManagementState {
  const menuItems = SAMPLE_MENU.map((item) => ({ ...item, stockQuantity: item.openingStock }));
  const orders = createSeedOrders(menuItems);
  const sold = new Map<string, number>();
  for (const order of orders) {
    if (order.status === "CANCELLED") continue;
    for (const line of order.items) {
      sold.set(line.menuItemId, (sold.get(line.menuItemId) ?? 0) + line.quantity - line.refundedQuantity);
    }
  }
  const inventory = menuItems.map((item) => {
    const used = sold.get(item.id) ?? 0;
    return { ...item, stockQuantity: Math.max(0, item.openingStock - used) };
  });
  return {
    menuItems: inventory,
    orders,
    reservations: createSampleReservations(),
    favourites: [],
    cart: {},
    selectedRestaurantId: null,
    orderType: null,
    activeReservationId: null,
  };
}

export const SAMPLE_DATASET_ROWS = SAMPLE_MENU.map((item) => ({
  restaurant_id: item.restaurantId,
  name: RESTAURANTS.find((restaurant) => restaurant.id === item.restaurantId)?.name ?? "",
  has_bar: RESTAURANTS.find((restaurant) => restaurant.id === item.restaurantId)?.hasBar ?? false,
  item_id: item.id,
  item_name: item.name,
  category: item.category,
  price: item.price,
  cost_price: item.costPrice,
  stock_quantity: item.openingStock,
  tags: item.tags.join("; "),
  is_veg: item.isVeg,
  is_bar_item: item.isBar,
}));

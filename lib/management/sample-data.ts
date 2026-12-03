import type { ManagementState, MenuItem, Order, OrderLine, Restaurant, Reservation } from "./model";

export const RESTAURANTS: Restaurant[] = [
  { id: "R01", name: "Harbor & Hearth", city: "Bengaluru", hasBar: true, description: "Wood-fired plates · craft drinks", mark: "HH", tone: "sage" },
  { id: "R02", name: "Saffron Lane", city: "Mysuru", hasBar: false, description: "South Indian classics · family dining", mark: "SL", tone: "amber" },
  { id: "R03", name: "Garden Spoon", city: "Bengaluru", hasBar: false, description: "Fresh bowls · garden kitchen", mark: "GS", tone: "mint" },
  { id: "R04", name: "Copper Plate Social", city: "Hyderabad", hasBar: true, description: "Deccan favourites · evening bar", mark: "CP", tone: "plum" },
];

type Template = Omit<MenuItem, "id" | "restaurantId" | "stockQuantity" | "openingStock"> & { seedStock: number; customerPick?: boolean; special?: boolean };

const FOOD: Template[] = [
  { name: "Mysore Masala Dosa", category: "Breakfast", price: 160, costPrice: 46, tags: [], isVeg: true, isBar: false, emoji: "🥞", seedStock: 72, customerPick: true },
  { name: "Ghee Podi Idli", category: "Breakfast", price: 135, costPrice: 39, tags: [], isVeg: true, isBar: false, emoji: "🍘", seedStock: 65 },
  { name: "Paneer Tikka", category: "Starters", price: 295, costPrice: 104, tags: [], isVeg: true, isBar: false, emoji: "🧀", seedStock: 68, special: true },
  { name: "Chicken 65", category: "Starters", price: 330, costPrice: 133, tags: [], isVeg: false, isBar: false, emoji: "🍗", seedStock: 70, customerPick: true },
  { name: "Crispy Chilli Chicken", category: "Starters", price: 365, costPrice: 146, tags: [], isVeg: false, isBar: false, emoji: "🌶️", seedStock: 74, special: true },
  { name: "Truffle Mushroom Pasta", category: "Mains", price: 425, costPrice: 158, tags: [], isVeg: true, isBar: false, emoji: "🍝", seedStock: 76, customerPick: true },
  { name: "Andhra Chicken Curry", category: "Mains", price: 380, costPrice: 151, tags: [], isVeg: false, isBar: false, emoji: "🍛", seedStock: 77 },
  { name: "Butter Paneer Bowl", category: "Mains", price: 320, costPrice: 109, tags: [], isVeg: true, isBar: false, emoji: "🥘", seedStock: 73, special: true },
  { name: "Smoked Chicken Pizza", category: "Pizza", price: 495, costPrice: 193, tags: [], isVeg: false, isBar: false, emoji: "🍕", seedStock: 80, customerPick: true },
  { name: "Garden Margherita", category: "Pizza", price: 405, costPrice: 131, tags: [], isVeg: true, isBar: false, emoji: "🍕", seedStock: 78 },
  { name: "Garden Smash Burger", category: "Burgers", price: 345, costPrice: 126, tags: [], isVeg: false, isBar: false, emoji: "🍔", seedStock: 84, customerPick: true },
  { name: "Paneer Kathi Roll", category: "Burgers", price: 275, costPrice: 92, tags: [], isVeg: true, isBar: false, emoji: "🌯", seedStock: 70 },
  { name: "Millet Buddha Bowl", category: "Healthy", price: 325, costPrice: 111, tags: [], isVeg: true, isBar: false, emoji: "🥗", seedStock: 76, special: true },
  { name: "Greek Garden Salad", category: "Healthy", price: 270, costPrice: 94, tags: [], isVeg: true, isBar: false, emoji: "🥬", seedStock: 67 },
  { name: "Coastal Fish Tikka", category: "Starters", price: 440, costPrice: 188, tags: [], isVeg: false, isBar: false, emoji: "🐟", seedStock: 56, special: true },
  { name: "Dal Makhani", category: "Mains", price: 275, costPrice: 87, tags: [], isVeg: true, isBar: false, emoji: "🍲", seedStock: 82 },
  { name: "Hyderabadi Chicken Biryani", category: "Mains", price: 390, costPrice: 164, tags: [], isVeg: false, isBar: false, emoji: "🍚", seedStock: 88, customerPick: true },
  { name: "Mushroom Pepper Fry", category: "Starters", price: 285, costPrice: 98, tags: [], isVeg: true, isBar: false, emoji: "🍄", seedStock: 64 },
  { name: "Roasted Pumpkin Bowl", category: "Healthy", price: 305, costPrice: 103, tags: [], isVeg: true, isBar: false, emoji: "🎃", seedStock: 62, customerPick: true },
  { name: "Mango Cheesecake", category: "Desserts", price: 235, costPrice: 78, tags: [], isVeg: true, isBar: false, emoji: "🍰", seedStock: 46, special: true },
  { name: "Warm Gulab Jamun", category: "Desserts", price: 120, costPrice: 35, tags: [], isVeg: true, isBar: false, emoji: "🍮", seedStock: 60 },
  { name: "Filter Coffee", category: "Drinks", price: 105, costPrice: 27, tags: [], isVeg: true, isBar: false, emoji: "☕", seedStock: 95, customerPick: true },
  { name: "Fresh Lime Soda", category: "Drinks", price: 130, costPrice: 32, tags: [], isVeg: true, isBar: false, emoji: "🍋", seedStock: 90 },
  { name: "Kokum Cooler", category: "Drinks", price: 145, costPrice: 38, tags: [], isVeg: true, isBar: false, emoji: "🧋", seedStock: 78, special: true },
];

const BAR: Template[] = [
  { name: "Kingfisher Premium", category: "Bar", price: 290, costPrice: 98, tags: [], isVeg: false, isBar: true, emoji: "🍺", seedStock: 55, customerPick: true },
  { name: "House Red Wine · Glass", category: "Bar", price: 495, costPrice: 174, tags: [], isVeg: false, isBar: true, emoji: "🍷", seedStock: 42, special: true },
  { name: "Gin & Tonic", category: "Bar", price: 560, costPrice: 164, tags: [], isVeg: false, isBar: true, emoji: "🍸", seedStock: 38, customerPick: true },
  { name: "Old Fashioned", category: "Bar", price: 650, costPrice: 152, tags: [], isVeg: false, isBar: true, emoji: "🥃", seedStock: 34, special: true },
];

export const SAMPLE_MENU: MenuItem[] = RESTAURANTS.flatMap((restaurant, restaurantIndex) => {
  const templates = restaurant.hasBar ? [...FOOD, ...BAR] : FOOD;
  return templates.map((template, itemIndex) => ({
    id: `${restaurant.id}-I${String(itemIndex + 1).padStart(3, "0")}`,
    restaurantId: restaurant.id,
    name: template.name,
    category: template.category,
    price: template.price + ((restaurantIndex * 13 + itemIndex * 7) % 4) * 5,
    costPrice: template.costPrice + (restaurantIndex % 2) * 3,
    stockQuantity: template.seedStock,
    openingStock: template.seedStock,
    tags: [
      ...(template.customerPick && (itemIndex + restaurantIndex) % 3 !== 1 ? ["Customer Favourite"] : []),
      ...(template.special && (itemIndex + restaurantIndex) % 4 !== 2 ? ["Restaurant Special"] : []),
    ],
    isVeg: template.isVeg,
    isBar: template.isBar,
    emoji: template.emoji,
  }));
});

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

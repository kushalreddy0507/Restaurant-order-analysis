/**
 * Seed script — creates staff users, a full menu, tables and ~90 days of orders.
 * Run with: npm run db:seed
 */
import { PrismaClient, OrderType, OrderStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Deterministic PRNG so every seed run looks the same.
let seed = 20261202;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function between(min: number, max: number) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function weighted<T>(items: { value: T; weight: number }[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rand() * total;
  for (const i of items) {
    r -= i.weight;
    if (r <= 0) return i.value;
  }
  return items[items.length - 1].value;
}

const catalogs = [
  {
    name: "Starters",
    description: "Small plates to open the meal",
    items: [
      { name: "Loaded Nachos", price: 8.5, cost: 3.1, weight: 9 },
      { name: "Crispy Calamari", price: 9.9, cost: 4.6, weight: 6 },
      { name: "Tomato Basil Soup", price: 5.5, cost: 1.4, weight: 5 },
      { name: "Garlic Bread", price: 4.5, cost: 1.1, weight: 8 },
      { name: "Buffalo Wings", price: 10.5, cost: 4.9, weight: 7 },
    ],
  },
  {
    name: "Mains",
    description: "The heart of the menu",
    items: [
      { name: "Grilled Chicken Burger", price: 14.5, cost: 5.2, weight: 10 },
      { name: "Beef Tenderloin", price: 28.0, cost: 13.4, weight: 4 },
      { name: "Margherita Pizza", price: 13.0, cost: 4.1, weight: 9 },
      { name: "Pepperoni Pizza", price: 15.0, cost: 5.0, weight: 8 },
      { name: "Paneer Butter Masala", price: 12.5, cost: 3.6, weight: 7 },
      { name: "Grilled Salmon", price: 24.0, cost: 11.8, weight: 3 },
      { name: "Chicken Alfredo Pasta", price: 15.5, cost: 5.4, weight: 7 },
      { name: "Veggie Burrito Bowl", price: 11.5, cost: 3.2, weight: 6 },
      { name: "BBQ Ribs", price: 26.0, cost: 12.5, weight: 3 },
    ],
  },
  {
    name: "Desserts",
    description: "Sweet finishes",
    items: [
      { name: "Chocolate Lava Cake", price: 7.5, cost: 2.2, weight: 7 },
      { name: "New York Cheesecake", price: 7.0, cost: 2.4, weight: 5 },
      { name: "Tiramisu", price: 8.0, cost: 2.6, weight: 4 },
      { name: "Vanilla Ice Cream", price: 4.5, cost: 1.0, weight: 6 },
      { name: "Gulab Jamun", price: 5.0, cost: 1.3, weight: 5 },
    ],
  },
  {
    name: "Beverages",
    description: "Cold and hot drinks",
    items: [
      { name: "Fresh Lime Soda", price: 3.5, cost: 0.7, weight: 10 },
      { name: "Cold Coffee", price: 4.9, cost: 1.5, weight: 7 },
      { name: "Masala Chai", price: 2.5, cost: 0.5, weight: 9 },
      { name: "Mango Smoothie", price: 5.5, cost: 1.9, weight: 6 },
      { name: "Craft Lemonade", price: 4.5, cost: 1.0, weight: 5 },
      { name: "Sparkling Water", price: 2.9, cost: 0.8, weight: 4 },
    ],
  },
  {
    name: "Sides",
    description: "Extras and accompaniments",
    items: [
      { name: "French Fries", price: 4.0, cost: 0.9, weight: 10 },
      { name: "Onion Rings", price: 4.5, cost: 1.2, weight: 6 },
      { name: "Caesar Salad", price: 6.5, cost: 2.0, weight: 5 },
      { name: "Garlic Mashed Potatoes", price: 5.0, cost: 1.4, weight: 4 },
      { name: "Coleslaw", price: 3.5, cost: 0.8, weight: 3 },
    ],
  },
];

const tables = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "Patio 1", "Patio 2"];

async function main() {
  console.log("Clearing existing data…");
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.category.deleteMany();
  await prisma.restaurantTable.deleteMany();
  await prisma.user.deleteMany();

  console.log("Creating users…");
  const hash = (pw: string) => bcrypt.hash(pw, 10);
  await prisma.user.createMany({
    data: [
      {
        name: "Admin",
        email: "admin@bistro.dev",
        passwordHash: await hash("Admin@123"),
        role: "ADMIN",
      },
      {
        name: "Maya Manager",
        email: "manager@bistro.dev",
        passwordHash: await hash("Manager@123"),
        role: "MANAGER",
      },
      {
        name: "Sam Staff",
        email: "staff@bistro.dev",
        passwordHash: await hash("Staff@123"),
        role: "STAFF",
      },
    ],
  });

  console.log("Creating categories and menu items…");
  const itemRows: { id: string; price: number; cost: number; weight: number }[] = [];

  for (const cat of catalogs) {
    const category = await prisma.category.create({
      data: { name: cat.name, description: cat.description },
    });
    for (const it of cat.items) {
      const created = await prisma.menuItem.create({
        data: {
          name: it.name,
          description: `${it.name} — prepared fresh in-house.`,
          price: it.price,
          cost: it.cost,
          categoryId: category.id,
        },
      });
      itemRows.push({
        id: created.id,
        price: it.price,
        cost: it.cost,
        weight: it.weight,
      });
    }
  }

  console.log("Creating tables…");
  const tableRows = await Promise.all(
    tables.map((label, i) =>
      prisma.restaurantTable.create({ data: { label, capacity: 2 + (i % 4) } })
    )
  );

  console.log("Creating 90 days of orders…");
  const types: OrderType[] = [OrderType.DINE_IN, OrderType.TAKEAWAY, OrderType.DELIVERY];
  const now = new Date();

  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    const day = new Date(now);
    day.setDate(day.getDate() - dayOffset);
    const dow = day.getDay();

    // weekends busier; a gentle upward trend over the quarter
    const weekendBoost = dow === 0 || dow === 6 ? 1.45 : 1;
    const trend = 1 + (89 - dayOffset) * 0.003;
    const orderCount = Math.round(between(14, 26) * weekendBoost * trend);

    for (let i = 0; i < orderCount; i++) {
      const hour = weighted([
        { value: 12, weight: 6 },
        { value: 13, weight: 10 },
        { value: 14, weight: 5 },
        { value: 18, weight: 8 },
        { value: 19, weight: 14 },
        { value: 20, weight: 16 },
        { value: 21, weight: 9 },
        { value: 22, weight: 3 },
      ]);
      const createdAt = new Date(day);
      createdAt.setHours(hour, between(0, 59), between(0, 59), 0);

      const type = weighted([
        { value: OrderType.DINE_IN, weight: 6 },
        { value: OrderType.TAKEAWAY, weight: 3 },
        { value: OrderType.DELIVERY, weight: 2 },
      ]);

      // ~3% of orders get cancelled
      const cancelled = rand() < 0.03;
      const status: OrderStatus = cancelled
        ? OrderStatus.CANCELLED
        : OrderStatus.COMPLETED;

      const lineCount = between(1, 4);
      const chosen = new Set<string>();
      const items: {
        menuItemId: string;
        quantity: number;
        unitPrice: number;
        unitCost: number;
      }[] = [];

      for (let l = 0; l < lineCount; l++) {
        const item = weighted(
          itemRows.map((r) => ({ value: r, weight: r.weight }))
        );
        if (chosen.has(item.id)) continue;
        chosen.add(item.id);
        items.push({
          menuItemId: item.id,
          quantity: weighted([
            { value: 1, weight: 6 },
            { value: 2, weight: 3 },
            { value: 3, weight: 1 },
          ]),
          unitPrice: item.price,
          unitCost: item.cost,
        });
      }

      const order = await prisma.order.create({
        data: {
          type,
          status,
          createdAt,
          completedAt: cancelled ? null : createdAt,
          tableId:
            type === OrderType.DINE_IN ? pick(tableRows).id : null,
          customerName: rand() < 0.4 ? pick(["Aarav", "Riya", "Noah", "Ella", "Kabir", "Mia", "Leo", "Zara"]) : null,
          items: { create: items },
        },
      });

      // touch orderNumber ordering sanity (autoincrement handles it)
      void order;
    }
  }

  const counts = {
    orders: await prisma.order.count(),
    items: await prisma.menuItem.count(),
    users: await prisma.user.count(),
  };
  console.log("Seed complete:", counts);
  console.log("Login with admin@bistro.dev / Admin@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

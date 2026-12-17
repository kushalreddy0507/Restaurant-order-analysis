import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { OrderMode, OrderStatus, OrderSubType, OrderType, PaymentMethod, PaymentStatus, Prisma, PrismaClient, Role } from "@prisma/client";

type Fixture = {
  restaurants: Array<{ id: string; name: string; city: string; hasBar: boolean; description: string; mark: string; tone: string }>;
  menuItems: Array<{ id: string; restaurantId: string; name: string; description?: string; category: string; price: number; costPrice: number; stockQuantity: number; openingStock: number; tags: string[]; isVeg: boolean; isBar: boolean }>;
};

const fixture = JSON.parse(readFileSync(join(__dirname, "../lib/management/sample-data.json"), "utf8")) as Fixture;
const prisma = new PrismaClient();
const legacyCategoryOrder = ["Starters", "Mains", "Desserts", "Drinks", "Breakfast", "Healthy", "Burgers", "Pizza"];
const targetCategories = [...new Set([...legacyCategoryOrder, ...fixture.menuItems.map((item) => item.category)])];
const ordersPerOutlet = 150;
const customerNames = [
  "Aarav Shah", "Aanya Rao", "Kabir Mehta", "Diya Nair", "Arjun Reddy", "Ira Kapoor", "Vivaan Iyer", "Anaya Das", "Reyansh Gupta", "Saanvi Menon",
  "Advik Joshi", "Myra Kulkarni", "Krishna Bhat", "Kiara Patil", "Rohan Shetty", "Tara Naidu", "Ishaan Verma", "Meera Pillai", "Dhruv Sinha", "Zoya Khan",
  "Neel Chawla", "Anvi Desai", "Ritvik Rao", "Sara Thomas", "Dev Malhotra", "Nisha Bose", "Om Prakash", "Aditi Krishnan", "Yash Arora", "Leela Ramesh",
  "Samir Jain", "Mira Fernandes", "Kian D'Souza", "Rhea Suresh", "Akhil Varma", "Nandini Ghosh", "Manav Bedi", "Ishita Roy", "Harsh Venkatesh", "Pia George",
  "Ayaan Chandra", "Shreya Kulkarni", "Neil Mathew", "Lavanya Rao", "Siddharth Bose", "Tia Nambiar", "Karthik Das", "Aisha Mirza", "Rishi Anand", "Anika Sen",
  "Parth Joshi", "Mahi Reddy", "Devika Iyer", "Raghav Menon", "Sana Qureshi", "Varun Pillai", "Kavya Shah", "Samar Kapoor", "Nila Joseph", "Rehan Ali",
];
const outletDetails: Record<string, { location: string; phone: string }> = {
  R01: { location: "Indiranagar, Bengaluru", phone: "+91-8040010001" },
  R02: { location: "Kuvempunagar, Mysuru", phone: "+91-8214010002" },
  R03: { location: "Jayanagar, Bengaluru", phone: "+91-8040010003" },
  R04: { location: "Jubilee Hills, Hyderabad", phone: "+91-4040010004" },
};

function selectedMenu(restaurantId: string) {
  const outletItems = fixture.menuItems.filter((item) => item.restaurantId === restaurantId);
  // Keep the original first 15 in the same order so existing sample order keys
  // continue to refer to the same dishes, then publish every additional item.
  const legacy = legacyCategoryOrder.flatMap((category) => outletItems.filter((item) => item.category === category).slice(0, 2)).slice(0, 15);
  const legacyIds = new Set(legacy.map((item) => item.id));
  return [...legacy, ...outletItems.filter((item) => !legacyIds.has(item.id))];
}

async function ensureUser(input: { email: string; name: string; role: Role; envKey: string; localPassword: string }) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) return existing;
  const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  const password = process.env[input.envKey] || (isProduction ? "" : input.localPassword);
  if (password.length < 8) {
    if (isProduction) {
      console.info(`Skipping ${input.email}; set ${input.envKey} to create this demo account in production.`);
      return null;
    }
    throw new Error(`${input.envKey} must be set to a password of at least eight characters before creating ${input.email}.`);
  }
  return prisma.user.create({ data: { email: input.email, name: input.name, role: input.role, passwordHash: await bcrypt.hash(password, 12) } });
}

function money(value: number) {
  return new Prisma.Decimal(value.toFixed(2));
}

async function main() {
  const [admin, manager, staff, demoCustomer] = await Promise.all([
    ensureUser({ email: "admin@mise.demo", name: "Demo Admin", role: Role.ADMIN, envKey: "SEED_ADMIN_PASSWORD", localPassword: "Admin@123" }),
    ensureUser({ email: "manager@mise.demo", name: "Demo Manager", role: Role.MANAGER, envKey: "SEED_MANAGER_PASSWORD", localPassword: "Manager@123" }),
    ensureUser({ email: "staff@mise.demo", name: "Demo Staff", role: Role.STAFF, envKey: "SEED_STAFF_PASSWORD", localPassword: "Staff@123" }),
    ensureUser({ email: "customer@mise.demo", name: "Demo Customer", role: Role.CUSTOMER, envKey: "SEED_CUSTOMER_PASSWORD", localPassword: "Customer@123" }),
  ]);
  void admin;
  void manager;
  void staff;

  const restaurants = new Map<string, { id: string; slug: string; hasBar: boolean; name: string }>();
  for (const source of fixture.restaurants) {
    const details = outletDetails[source.id];
    if (!details) throw new Error(`Missing business details for outlet ${source.id}.`);
    const restaurant = await prisma.restaurant.upsert({
      where: { slug: source.id },
      create: { slug: source.id, name: source.name, city: source.city, location: details.location, phone: details.phone, hasBar: source.hasBar, description: source.description, mark: source.mark, tone: source.tone },
      update: { name: source.name, city: source.city, location: details.location, phone: details.phone, hasBar: source.hasBar, description: source.description, mark: source.mark, tone: source.tone },
    });
    restaurants.set(source.id, restaurant);
  }

  const categories = new Map<string, string>();
  for (const name of targetCategories) {
    const category = await prisma.category.upsert({ where: { name }, create: { name }, update: {} });
    categories.set(name, category.id);
  }

  const menuByOutlet = new Map<string, Array<{ id: string; price: number; cost: number }>>();
  for (const source of fixture.restaurants) {
    const restaurant = restaurants.get(source.id)!;
    const items = selectedMenu(source.id);
    const expectedItems = fixture.menuItems.filter((item) => item.restaurantId === source.id).length;
    if (items.length !== expectedItems) throw new Error(`Expected ${expectedItems} menu items for ${source.id}, found ${items.length}.`);
    const seededItems: Array<{ id: string; price: number; cost: number }> = [];
    for (const [index, item] of items.entries()) {
      const key = `studio-${source.id}-${String(index + 1).padStart(2, "0")}`;
      const menu = await prisma.menuItem.upsert({
        where: { sourceKey: key },
        create: { sourceKey: key, restaurantId: restaurant.id, categoryId: categories.get(item.category)!, name: item.name, description: item.description ?? `${item.name}, prepared fresh at ${restaurant.name}.`, price: item.price, cost: item.costPrice, isVeg: item.isVeg, isAlcoholic: item.isBar, tags: item.tags, openingStock: item.openingStock, stockQuantity: item.stockQuantity, isActive: true },
        update: { restaurantId: restaurant.id, categoryId: categories.get(item.category)!, name: item.name, description: item.description ?? `${item.name}, prepared fresh at ${restaurant.name}.`, price: item.price, cost: item.costPrice, isVeg: item.isVeg, isAlcoholic: item.isBar, tags: item.tags, isActive: true },
      });
      seededItems.push({ id: menu.id, price: Number(menu.price), cost: Number(menu.cost) });
    }
    menuByOutlet.set(source.id, seededItems);
    console.info(`Synced ${seededItems.length} menu items for ${source.name}.`);

    for (let tableIndex = 1; tableIndex <= 12; tableIndex += 1) {
      const label = `${source.id}-T${String(tableIndex).padStart(2, "0")}`;
      const capacity = [2, 2, 2, 4, 4, 4, 4, 6, 6, 6, 8, 8][tableIndex - 1];
      await prisma.restaurantTable.upsert({ where: { label }, create: { restaurantId: restaurant.id, label, capacity }, update: { restaurantId: restaurant.id, capacity, isActive: true } });
    }
  }

  const completedSample = await prisma.order.count({ where: { seedKey: { startsWith: "restaurant-studio-" } } });
  if (completedSample >= fixture.restaurants.length * ordersPerOutlet) {
    if (demoCustomer && !await prisma.customer.findUnique({ where: { userId: demoCustomer.id }, select: { id: true } })) {
      await prisma.customer.updateMany({ where: { email: demoCustomer.email, userId: null }, data: { userId: demoCustomer.id } });
    }
    console.info(`Restaurant Studio already has ${completedSample} sample orders. The full catalog and branch tables have been synchronized.`);
    return;
  }

  const customers = [];
  for (const [index, name] of customerNames.entries()) {
    const email = index === 0 ? "customer@mise.demo" : `customer${String(index + 1).padStart(3, "0")}@restaurantstudio.demo`;
    const phone = `+91-90000${String(index).padStart(5, "0")}`;
    const customer = await prisma.customer.upsert({
      where: { email },
      create: { name, email, phone, ...(index === 0 && demoCustomer ? { userId: demoCustomer.id } : {}) },
      update: { name, phone, ...(index === 0 && demoCustomer ? { userId: demoCustomer.id } : {}) },
    });
    customers.push(customer);
  }

  const orderInputs: Array<{
    id: string; seedKey: string; restaurantId: string; customerId: string; userId?: string; type: OrderType; mode: OrderMode; subType?: OrderSubType;
    status: OrderStatus; totalAmount: Prisma.Decimal; customerName: string; createdAt: Date; completedAt: Date | null;
    items: Array<{ id: string; orderId: string; menuItemId: string; quantity: number; unitPrice: Prisma.Decimal; unitCost: Prisma.Decimal }>;
    payment: { id: string; orderId: string; amount: Prisma.Decimal; method: PaymentMethod; status: PaymentStatus; paymentDate: Date; createdAt: Date };
  }> = [];
  const now = Date.now();
  for (const [outletIndex, source] of fixture.restaurants.entries()) {
    const restaurant = restaurants.get(source.id)!;
    const menu = menuByOutlet.get(source.id)!;
    for (let orderIndex = 0; orderIndex < ordersPerOutlet; orderIndex += 1) {
      const serial = outletIndex * 150 + orderIndex;
      const id = randomUUID();
      const seedKey = `restaurant-studio-${source.id}-${String(orderIndex + 1).padStart(3, "0")}`;
      const customer = customers[(serial * 17 + outletIndex * 7) % customers.length];
      const ageDays = orderIndex % 90;
      const createdAt = new Date(now - ageDays * 86_400_000);
      createdAt.setUTCHours(11 + ((serial * 7) % 11), (serial * 13) % 60, 0, 0);
      const statusSlot = serial % 20;
      const status: OrderStatus = statusSlot === 0 ? OrderStatus.CANCELLED : statusSlot === 1 ? OrderStatus.PLACED : statusSlot === 2 ? OrderStatus.PREPARING : statusSlot % 3 === 0 ? OrderStatus.SERVED : statusSlot % 3 === 1 ? OrderStatus.DELIVERED : OrderStatus.COMPLETED;
      const mode = serial % 3 === 0 ? OrderMode.DINE_IN : OrderMode.ONLINE;
      const subType = mode === OrderMode.ONLINE ? (serial % 2 === 0 ? OrderSubType.TAKEAWAY : OrderSubType.DELIVERY) : undefined;
      const type = mode === OrderMode.DINE_IN ? OrderType.DINE_IN : subType === OrderSubType.DELIVERY ? OrderType.DELIVERY : OrderType.TAKEAWAY;
      const lineCount = 2 + (serial % 3);
      const lines = [];
      const usedIndexes = new Set<number>();
      for (let lineIndex = 0; lineIndex < lineCount; lineIndex += 1) {
        const menuIndex = (serial * 7 + lineIndex * 5 + 3) % menu.length;
        if (usedIndexes.has(menuIndex)) continue;
        usedIndexes.add(menuIndex);
        const item = menu[menuIndex];
        const quantity = 1 + ((serial + lineIndex) % 3);
        lines.push({ menuItemId: item.id, quantity, unitPrice: item.price, unitCost: item.cost });
      }
      const totalCents = lines.reduce((sum, line) => sum + Math.round(line.unitPrice * 100) * line.quantity, 0);
      const totalAmount = money(totalCents / 100);
      const isPaid = status === OrderStatus.SERVED || status === OrderStatus.DELIVERED || status === OrderStatus.COMPLETED;
      const paymentStatus = isPaid ? PaymentStatus.PAID : status === OrderStatus.CANCELLED ? PaymentStatus.FAILED : PaymentStatus.PENDING;
      const items = lines.map((line) => ({ id: randomUUID(), orderId: id, menuItemId: line.menuItemId, quantity: line.quantity, unitPrice: money(line.unitPrice), unitCost: money(line.unitCost) }));
      orderInputs.push({
        id, seedKey, restaurantId: restaurant.id, customerId: customer.id,
        ...(customer.userId ? { userId: customer.userId } : {}), type, mode, ...(subType ? { subType } : {}), status, totalAmount,
        customerName: customer.name, createdAt, completedAt: isPaid ? createdAt : null, items,
        payment: { id: randomUUID(), orderId: id, amount: totalAmount, method: [PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.UPI][serial % 3], status: paymentStatus, paymentDate: createdAt, createdAt },
      });
    }
  }

  const seedKeys = orderInputs.map((order) => order.seedKey);
  const existing = await prisma.order.findMany({ where: { seedKey: { in: seedKeys } }, select: { seedKey: true } });
  const existingKeys = new Set(existing.map((order) => order.seedKey));
  const missing = orderInputs.filter((order) => !existingKeys.has(order.seedKey));
  if (missing.length) {
    await prisma.$transaction([
      prisma.order.createMany({ data: missing.map(({ items, payment, ...order }) => order), skipDuplicates: true }),
      prisma.orderItem.createMany({ data: missing.flatMap((order) => order.items), skipDuplicates: true }),
      prisma.payment.createMany({ data: missing.map((order) => order.payment), skipDuplicates: true }),
    ]);
  }

  const [restaurantCount, menuCount, customerCount, seededOrderCount, paymentCount] = await Promise.all([
    prisma.restaurant.count(),
    prisma.menuItem.count({ where: { sourceKey: { startsWith: "studio-" } } }),
    prisma.customer.count(),
    prisma.order.count({ where: { seedKey: { startsWith: "restaurant-studio-" } } }),
    prisma.payment.count(),
  ]);
  console.info(`Restaurant Studio seed ready: ${restaurantCount} outlets, ${targetCategories.length} categories, ${menuCount} seeded menu items, ${customerCount} customers, ${seededOrderCount} sample orders, ${paymentCount} payments.`);
  console.info("Sample orders span the last 90 days; paid records use CASH, CARD, and UPI payment methods.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());

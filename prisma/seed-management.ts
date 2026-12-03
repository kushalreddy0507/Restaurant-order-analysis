import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient, OrderMode, OrderStatus, OrderSubType, OrderType, Role, StockChangeType } from "@prisma/client";

type Fixture = {
  restaurants: Array<{ id: string; name: string; city: string; hasBar: boolean; description: string; mark: string; tone: string }>;
  menuItems: Array<{ id: string; restaurantId: string; name: string; category: string; price: number; costPrice: number; stockQuantity: number; openingStock: number; tags: string[]; isVeg: boolean; isBar: boolean }>;
};

const fixture = JSON.parse(readFileSync(join(__dirname, "../lib/management/sample-data.json"), "utf8")) as Fixture;
const prisma = new PrismaClient();

async function upsertUser(input: { email: string; name: string; role: Role; password: string }) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.upsert({ where: { email: input.email }, create: { email: input.email, name: input.name, role: input.role, passwordHash }, update: {} });
}

function seedPassword(name: string, localDefault: string) {
  const configured = process.env[name];
  if (configured && configured.length >= 8) return configured;
  if (process.env.NODE_ENV === "production") throw new Error(name + " must be set to a password of at least eight characters before seeding production.");
  return localDefault;
}

async function main() {
  const users = await Promise.all([
    upsertUser({ email: "customer@mise.demo", name: "Demo Customer", role: Role.CUSTOMER, password: seedPassword("SEED_CUSTOMER_PASSWORD", "Customer@123") }),
    upsertUser({ email: "staff@mise.demo", name: "Demo Staff", role: Role.STAFF, password: seedPassword("SEED_STAFF_PASSWORD", "Staff@123") }),
    upsertUser({ email: "admin@mise.demo", name: "Demo Admin", role: Role.ADMIN, password: seedPassword("SEED_ADMIN_PASSWORD", "Admin@123") }),
  ]);
  const customer = users[0];
  const restaurants = new Map<string, { id: string; slug: string; hasBar: boolean }>();

  for (const source of fixture.restaurants) {
    const restaurant = await prisma.restaurant.upsert({ where: { slug: source.id }, create: { slug: source.id, name: source.name, city: source.city, hasBar: source.hasBar, description: source.description, mark: source.mark, tone: source.tone }, update: { name: source.name, city: source.city, hasBar: source.hasBar, description: source.description, mark: source.mark, tone: source.tone } });
    restaurants.set(source.id, restaurant);
  }

  const seededMenu = new Map<string, { id: string; restaurantId: string; cost: number; stock: number }>();
  for (const source of fixture.menuItems) {
    const restaurant = restaurants.get(source.restaurantId)!;
    const category = await prisma.category.upsert({ where: { name: source.category }, create: { name: source.category }, update: {} });
    const menu = await prisma.menuItem.upsert({ where: { sourceKey: source.id }, create: { sourceKey: source.id, restaurantId: restaurant.id, name: source.name, categoryId: category.id, price: source.price, cost: source.costPrice, isVeg: source.isVeg, isAlcoholic: source.isBar, tags: source.tags, openingStock: source.openingStock, stockQuantity: source.openingStock }, update: { restaurantId: restaurant.id, name: source.name, categoryId: category.id, price: source.price, cost: source.costPrice, isVeg: source.isVeg, isAlcoholic: source.isBar, tags: source.tags, isActive: true } });
    seededMenu.set(source.id, { id: menu.id, restaurantId: restaurant.id, cost: Number(menu.cost), stock: menu.stockQuantity });
  }

  for (const source of fixture.restaurants) {
    const restaurant = restaurants.get(source.id)!;
    for (let index = 0; index < 12; index += 1) {
      const label = `${source.id}-T${String(index + 1).padStart(2, "0")}`;
      const capacity = [2, 2, 2, 4, 4, 4, 4, 6, 6, 6, 8, 8][index];
      await prisma.restaurantTable.upsert({ where: { label }, create: { restaurantId: restaurant.id, label, capacity }, update: { restaurantId: restaurant.id, capacity, isActive: true } });
    }
  }

  const restaurantIds = [...restaurants.values()].map((restaurant) => restaurant.id);
  const existingOrderCount = await prisma.order.count({ where: { restaurantId: { in: restaurantIds } } });
  await prisma.$transaction(async (tx) => {
    if (existingOrderCount === 0) {
      const tables = await tx.restaurantTable.findMany({ where: { restaurantId: { in: restaurantIds }, isActive: true }, orderBy: { label: "asc" } });
      for (const source of fixture.restaurants) {
        const restaurant = restaurants.get(source.id)!;
        const menu = fixture.menuItems.filter((item) => item.restaurantId === source.id && (restaurant.hasBar || !item.isBar));
        const restaurantTables = tables.filter((table) => table.restaurantId === restaurant.id);
        for (let index = 0; index < 20; index += 1) {
        const date = new Date();
        date.setUTCDate(date.getUTCDate() - (index + 1));
        date.setUTCHours(11 + ((index * 3) % 10), (index * 17) % 60, 0, 0);
        const dineIn = index % 3 === 0;
        const mode = dineIn ? OrderMode.DINE_IN : OrderMode.ONLINE;
        const subtype = dineIn ? null : index % 2 === 0 ? OrderSubType.TAKEAWAY : OrderSubType.DELIVERY;
        const type = dineIn ? OrderType.DINE_IN : subtype === OrderSubType.DELIVERY ? OrderType.DELIVERY : OrderType.TAKEAWAY;
        const status: OrderStatus = index < 2 && !dineIn ? OrderStatus.PLACED : dineIn ? OrderStatus.SERVED : OrderStatus.DELIVERED;
        const table = dineIn ? restaurantTables[index % restaurantTables.length] : undefined;
        const reservation = table ? await tx.reservation.create({ data: { restaurantId: restaurant.id, tableId: table.id, userId: customer.id, guestName: customer.name, partySize: Math.min(table.capacity, 2), startAt: date, endAt: new Date(date.getTime() + 90 * 60_000), status: "COMPLETED" } }) : undefined;
        const candidateItems = [menu[(index * 3 + 1) % menu.length], menu[(index * 7 + 9) % menu.length]];
        const orderLines = candidateItems.filter((item, lineIndex, all) => all.findIndex((candidate) => candidate.id === item.id) === lineIndex).flatMap((item, lineIndex) => {
          const record = seededMenu.get(item.id)!;
          if (record.stock <= 0) return [];
          const quantity = 1 + ((index + lineIndex) % 2);
          const actualQuantity = Math.min(quantity, record.stock);
          record.stock -= actualQuantity;
          return [{ menuItemId: record.id, quantity: actualQuantity, unitPrice: item.price, unitCost: item.costPrice }];
        });
        for (const line of orderLines) {
          await tx.menuItem.update({ where: { id: line.menuItemId }, data: { stockQuantity: { decrement: line.quantity } } });
        }
        const order = await tx.order.create({ data: { restaurantId: restaurant.id, userId: customer.id, type, mode, subType: subtype, status, tableId: table?.id, reservationId: reservation?.id, customerName: customer.name, createdAt: date, completedAt: status === OrderStatus.DELIVERED || status === OrderStatus.SERVED ? date : null, items: { create: orderLines } } });
        await tx.stockLog.createMany({ data: orderLines.map((line) => ({ menuItemId: line.menuItemId, orderId: order.id, kind: StockChangeType.SALE, delta: -line.quantity, reason: `Seed order #${order.orderNumber}` })) });
        }
      }
    }

    for (const source of fixture.menuItems.slice(0, 8)) {
      const restaurant = restaurants.get(source.restaurantId)!;
      const menu = seededMenu.get(source.id)!;
      await tx.favourite.createMany({ data: [{ userId: customer.id, restaurantId: restaurant.id, menuItemId: menu.id }], skipDuplicates: true });
    }
  }, { timeout: 60_000, maxWait: 10_000 });

  console.info(`Management dataset ready: ${fixture.restaurants.length} restaurants, ${fixture.menuItems.length} menu items.`);
  console.info(existingOrderCount === 0 ? "Created 80 sample orders for the first seed." : `Kept existing orders; found ${existingOrderCount} already stored.`);
  console.info("Demo accounts: admin@mise.demo / Admin@123 · staff@mise.demo / Staff@123 · customer@mise.demo / Customer@123");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());

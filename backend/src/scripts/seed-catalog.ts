import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

type Fixture = {
  restaurants: Array<{ id: string; name: string; city: string; hasBar: boolean; description: string; mark: string; tone: string }>;
  menuItems: Array<{ id: string; restaurantId: string; name: string; category: string; price: number; costPrice: number; stockQuantity: number; openingStock: number; tags: string[]; isVeg: boolean; isBar: boolean }>;
};

const fixture = JSON.parse(readFileSync(join(__dirname, "../../../lib/management/sample-data.json"), "utf8")) as Fixture;
const prisma = new PrismaClient();
const tableCapacities = [2, 2, 2, 4, 4, 4, 4, 6, 6, 6, 8, 8];

async function main() {
  const restaurants = new Map<string, string>();
  for (const source of fixture.restaurants) {
    const restaurant = await prisma.restaurant.upsert({
      where: { slug: source.id },
      create: { slug: source.id, name: source.name, city: source.city, hasBar: source.hasBar, description: source.description, mark: source.mark, tone: source.tone },
      update: {},
    });
    restaurants.set(source.id, restaurant.id);
  }

  const categoryIds = new Map<string, string>();
  for (const item of fixture.menuItems) {
    let categoryId = categoryIds.get(item.category);
    if (!categoryId) {
      const category = await prisma.category.upsert({ where: { name: item.category }, create: { name: item.category }, update: {} });
      categoryId = category.id;
      categoryIds.set(item.category, categoryId);
    }
    await prisma.menuItem.upsert({
      where: { sourceKey: item.id },
      create: {
        sourceKey: item.id,
        restaurantId: restaurants.get(item.restaurantId)!,
        name: item.name,
        categoryId,
        price: item.price,
        cost: item.costPrice,
        isVeg: item.isVeg,
        isAlcoholic: item.isBar,
        tags: item.tags,
        stockQuantity: item.stockQuantity,
        openingStock: item.openingStock,
      },
      update: {},
    });
  }

  for (const source of fixture.restaurants) {
    const restaurantId = restaurants.get(source.id)!;
    for (let index = 0; index < tableCapacities.length; index += 1) {
      const label = `${source.id}-T${String(index + 1).padStart(2, "0")}`;
      await prisma.restaurantTable.upsert({
        where: { label },
        create: { restaurantId, label, capacity: tableCapacities[index] },
        update: {},
      });
    }
  }

  console.info(`Catalog ready: ${fixture.restaurants.length} restaurants, ${fixture.menuItems.length} menu items, ${fixture.restaurants.length * tableCapacities.length} tables.`);
  console.info("Existing catalog entries were left unchanged; no users or orders were created.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "./prisma";

const queryMenuItems = unstable_cache(
  async (categoryId: string, search: string) => prisma.menuItem.findMany({
    where: {
      ...(categoryId ? { categoryId } : {}),
      ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
    },
    orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    include: { category: { select: { id: true, name: true } } },
  }),
  ["menu-items"],
  { revalidate: 60, tags: ["menu-items"] },
);

const queryCategories = unstable_cache(
  async () => prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { items: true } } },
  }),
  ["categories"],
  { revalidate: 60, tags: ["categories", "menu-items"] },
);

export function getMenuItems(categoryId = "", search = "") {
  return queryMenuItems(categoryId, search);
}

export function getCategories() {
  return queryCategories();
}

export function invalidateMenuData() {
  revalidateTag("menu-items");
  revalidateTag("categories");
}

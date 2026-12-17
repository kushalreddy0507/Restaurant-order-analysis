import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate } from "../middleware/auth";
import { asyncHandler } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { listOrders } from "../services/orders.service";
import { listReservations } from "../services/reservations.service";
import { resolveRestaurant } from "./restaurant.routes";

export const workspaceRoutes = Router();

workspaceRoutes.use(authenticate);

workspaceRoutes.get("/", asyncHandler(async (request, response) => {
  const actor = {
    userId: request.auth!.userId,
    role: request.auth!.role === Role.CUSTOMER ? Role.CUSTOMER : request.auth!.role,
    name: request.auth!.name,
  };
  const orderActor = { ...actor, role: request.auth!.role === Role.CUSTOMER ? Role.CUSTOMER : request.auth!.role };
  const requestedId = request.query.restaurantId ? String(request.query.restaurantId).trim() : "";
  const includeRestaurants = request.query.includeRestaurants !== "false";

  const [restaurantRows, resolved] = await Promise.all([
    includeRestaurants ? prisma.restaurant.findMany({ orderBy: { name: "asc" } }) : Promise.resolve(null),
    requestedId ? resolveRestaurant(requestedId) : Promise.resolve(null),
  ]);

  const restaurants = restaurantRows?.map((restaurant) => ({
    id: restaurant.slug,
    name: restaurant.name,
    city: restaurant.city,
    location: restaurant.location ?? restaurant.city,
    address: restaurant.location,
    phone: restaurant.phone,
    hasBar: restaurant.hasBar,
    description: restaurant.description,
    mark: restaurant.mark,
    tone: restaurant.tone,
  }));

  const selected = resolved ?? null;
  if (!selected) {
    response.json({
      ...(restaurants ? { restaurants } : {}),
      selectedRestaurantId: null,
      menuItems: [],
      tables: [],
      orders: [],
      reservations: [],
      favourites: [],
      events: { stream: !process.env.VERCEL },
    });
    return;
  }

  const now = new Date();
  const [menuRows, tableRows, activeReservations, ordersResult, reservationsResult, favouriteRows] = await Promise.all([
    prisma.menuItem.findMany({
      where: { restaurantId: selected.id, isActive: true, ...(selected.hasBar ? {} : { isAlcoholic: false }) },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
      take: 250,
      include: { category: { select: { name: true } } },
    }),
    prisma.restaurantTable.findMany({
      where: { restaurantId: selected.id, isActive: true },
      orderBy: [{ capacity: "asc" }, { label: "asc" }],
      select: { id: true, label: true, capacity: true },
    }),
    prisma.reservation.findMany({
      where: { restaurantId: selected.id, status: { in: ["RESERVED", "OCCUPIED"] }, startAt: { lte: now }, endAt: { gt: now } },
      select: { tableId: true, status: true },
    }),
    listOrders(orderActor, { restaurantId: selected.slug, page: 1, limit: 100, skip: 0 }),
    listReservations(actor, selected.slug, 1, 200, 0),
    prisma.favourite.findMany({
      where: { userId: request.auth!.userId, restaurantId: selected.id },
      select: { menuItemId: true },
    }),
  ]);

  const statusByTable = new Map<string, string>();
  for (const reservation of activeReservations) {
    if (reservation.status === "OCCUPIED" || !statusByTable.has(reservation.tableId)) {
      statusByTable.set(reservation.tableId, reservation.status);
    }
  }

  response.json({
    ...(restaurants ? { restaurants } : {}),
    selectedRestaurantId: selected.slug,
    menuItems: menuRows.map((item) => ({
      id: item.id,
      restaurantId: selected.slug,
      name: item.name,
      category: item.category.name,
      price: Number(item.price),
      costPrice: Number(item.cost),
      stockQuantity: item.stockQuantity,
      openingStock: item.openingStock,
      tags: item.tags,
      dietaryTags: item.dietaryTags,
      allergens: item.allergens,
      allergenInfoVerified: item.allergenInfoVerified,
      isVeg: item.isVeg,
      isBar: item.isAlcoholic,
      emoji: item.isAlcoholic ? "🥃" : item.isVeg ? "🥗" : "🍽️",
    })),
    tables: tableRows.map((table) => ({
      ...table,
      restaurantId: selected.slug,
      status: statusByTable.get(table.id) === "OCCUPIED" ? "OCCUPIED" : statusByTable.has(table.id) ? "RESERVED" : "AVAILABLE",
    })),
    orders: ordersResult.orders,
    reservations: reservationsResult.reservations,
    favourites: favouriteRows.map((row) => row.menuItemId),
    events: { stream: !process.env.VERCEL },
  });
}));

import { Prisma, Role } from "@prisma/client";
import { HttpError } from "../lib/errors";
import { NO_SHOW_GRACE_MINUTES, RESERVATION_SLOT_MINUTES } from "../lib/domain";
import { prisma } from "../lib/prisma";
import { resolveRestaurant } from "../routes/restaurant.routes";
import { awardReservationPoints } from "./loyalty.service";

type Actor = { userId: string; role: Role; name: string };
type BookingInput = { restaurantId: string; tableId: string; partySize: number; date: string; time: string; guestName?: string };

const NO_SHOW_SWEEP_INTERVAL_MS = 30_000;
const OPENING_MINUTE = 11 * 60;
const LAST_SEATING_MINUTE = 22 * 60;
const lastSweepByScope = new Map<string, number>();

function noShowCutoff() {
  return new Date(Date.now() - NO_SHOW_GRACE_MINUTES * 60_000);
}

function activeReservationFilter(cutoff: Date): Prisma.ReservationWhereInput {
  return {
    OR: [
      { status: "OCCUPIED" },
      { status: "RESERVED", startAt: { gte: cutoff } },
    ],
  };
}

function offsetMinutes() {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(process.env.RESTAURANT_UTC_OFFSET ?? "+05:30");
  if (!match) return 330;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

export function parseRestaurantLocalTime(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new HttpError(400, "BOOKING_TIME_INVALID", "Provide a valid date and time.");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  if (!year || !month || !day || !Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) throw new HttpError(400, "BOOKING_TIME_INVALID", "Provide a valid date and time.");
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) throw new HttpError(400, "BOOKING_TIME_INVALID", "Provide a valid calendar date.");
  const local = Date.UTC(year, month - 1, day, hour, minute);
  return new Date(local - offsetMinutes() * 60_000);
}

export function validateReservationSlot(date: string, time: string) {
  const startAt = parseRestaurantLocalTime(date, time);
  const [hour, minute] = time.split(":").map(Number);
  const minuteOfDay = hour * 60 + minute;
  if (minute % 30 !== 0 || minuteOfDay < OPENING_MINUTE || minuteOfDay > LAST_SEATING_MINUTE) {
    throw new HttpError(400, "BOOKING_OUTSIDE_HOURS", "Choose a reservation time between 11:00 and 22:00 in 30-minute steps.");
  }
  if (startAt.getTime() < Date.now()) {
    throw new HttpError(400, "BOOKING_IN_PAST", "Choose a future time for the reservation.");
  }
  return startAt;
}

function restaurantTimeFields(value: Date) {
  const shifted = new Date(value.getTime() + offsetMinutes() * 60_000).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

function mapReservation(reservation: { id: string; bookingCode: string; restaurant: { slug: string }; guestName: string; partySize: number; startAt: Date; tableId: string; table: { label: string }; status: string; createdAt: Date }) {
  return { id: reservation.id, bookingCode: reservation.bookingCode, restaurantId: reservation.restaurant.slug, guestName: reservation.guestName, partySize: reservation.partySize, ...restaurantTimeFields(reservation.startAt), tableId: reservation.tableId, tableLabel: reservation.table.label, status: reservation.status, createdAt: reservation.createdAt.toISOString() };
}

async function expireNoShows(restaurantId?: string, force = false) {
  const scope = restaurantId ?? "__all__";
  const now = Date.now();
  if (!force && now - (lastSweepByScope.get(scope) ?? 0) < NO_SHOW_SWEEP_INTERVAL_MS) return;
  lastSweepByScope.set(scope, now);
  await prisma.reservation.updateMany({
    where: { status: "RESERVED", startAt: { lt: noShowCutoff() }, ...(restaurantId ? { restaurantId } : {}) },
    data: { status: "NO_SHOW" },
  });
}

export async function releaseNoShows() {
  await expireNoShows(undefined, true);
}

export async function availableTables(input: { restaurantId: string; date: string; time: string; partySize: number; excludeReservationId?: string }) {
  const restaurant = await resolveRestaurant(input.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const startAt = validateReservationSlot(input.date, input.time);
  const endAt = new Date(startAt.getTime() + RESERVATION_SLOT_MINUTES * 60_000);
  const cutoff = noShowCutoff();

  const tables = await prisma.restaurantTable.findMany({
    where: { restaurantId: restaurant.id, isActive: true, capacity: { gte: input.partySize } },
    orderBy: [{ capacity: "asc" }, { label: "asc" }],
  });
  if (!tables.length) {
    return { restaurantId: restaurant.slug, startAt: startAt.toISOString(), endAt: endAt.toISOString(), tables: [] };
  }

  const conflicts = await prisma.reservation.findMany({
    where: {
      restaurantId: restaurant.id,
      ...(input.excludeReservationId ? { id: { not: input.excludeReservationId } } : {}),
      tableId: { in: tables.map((table) => table.id) },
      AND: [activeReservationFilter(cutoff), { startAt: { lt: endAt }, endAt: { gt: startAt } }],
    },
    select: { tableId: true },
  });
  const busy = new Set(conflicts.map((reservation) => reservation.tableId));
  return {
    restaurantId: restaurant.slug,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    tables: tables.filter((table) => !busy.has(table.id)).map((table) => ({ id: table.id, label: table.label, capacity: table.capacity, status: "AVAILABLE" as const })),
  };
}

export async function listReservations(actor: Actor, restaurantKey: string | undefined, page: number, limit: number, skip: number) {
  const restaurant = restaurantKey ? await resolveRestaurant(restaurantKey) : null;
  if (restaurantKey && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  void expireNoShows(restaurant?.id).catch(() => undefined);
  const where: Prisma.ReservationWhereInput = { ...(actor.role === Role.CUSTOMER ? { userId: actor.userId } : {}), ...(restaurant ? { restaurantId: restaurant.id } : {}) };
  const rows = await prisma.reservation.findMany({ where, orderBy: [{ startAt: "asc" }, { createdAt: "desc" }], skip, take: limit, include: { restaurant: { select: { slug: true } }, table: { select: { label: true } } } });
  const total = skip > 0 || rows.length === limit ? await prisma.reservation.count({ where }) : rows.length;
  return { reservations: rows.map(mapReservation), pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function createReservation(actor: Actor, input: BookingInput) {
  const restaurant = await resolveRestaurant(input.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const startAt = validateReservationSlot(input.date, input.time);
  const endAt = new Date(startAt.getTime() + RESERVATION_SLOT_MINUTES * 60_000);
  const cutoff = noShowCutoff();

  const reservation = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string; label: string; capacity: number }>>`
      SELECT "id", "label", "capacity"
      FROM "RestaurantTable"
      WHERE "id" = ${input.tableId}::uuid AND "restaurantId" = ${restaurant.id}::uuid AND "isActive" = true
      FOR UPDATE
    `;
    const table = locked[0];
    if (!table || table.capacity < input.partySize) throw new HttpError(409, "TABLE_NOT_AVAILABLE", "This table cannot seat the requested party.");

    const overlapping = await tx.reservation.findFirst({
      where: { tableId: table.id, status: { in: ["RESERVED", "OCCUPIED"] }, startAt: { lt: endAt }, endAt: { gt: startAt } },
      select: { id: true, status: true, startAt: true },
    });
    if (overlapping) {
      if (overlapping.status === "RESERVED" && overlapping.startAt < cutoff) {
        await tx.reservation.updateMany({ where: { tableId: table.id, status: "RESERVED", startAt: { lt: cutoff } }, data: { status: "NO_SHOW" } });
        const remainingConflict = await tx.reservation.findFirst({
          where: { tableId: table.id, status: { in: ["RESERVED", "OCCUPIED"] }, startAt: { lt: endAt }, endAt: { gt: startAt } },
          select: { id: true },
        });
        if (remainingConflict) throw new HttpError(409, "TABLE_JUST_BOOKED", "That table was just booked. Choose another available table.");
      } else {
        throw new HttpError(409, "TABLE_JUST_BOOKED", "That table was just booked. Choose another available table.");
      }
    }

    return tx.reservation.create({
      data: { restaurantId: restaurant.id, tableId: table.id, userId: actor.userId, guestName: input.guestName?.trim() || actor.name, partySize: input.partySize, startAt, endAt, status: "RESERVED" },
      include: { restaurant: { select: { slug: true } }, table: { select: { label: true } } },
    });
  }, { timeout: 15_000, maxWait: 10_000 });
  return mapReservation(reservation);
}

export async function updateReservation(actor: Actor, id: string, input: Partial<BookingInput> & { status?: "OCCUPIED" | "COMPLETED" }) {
  const existing = await prisma.reservation.findUnique({ where: { id }, include: { restaurant: true, table: true } });
  if (!existing) throw new HttpError(404, "RESERVATION_NOT_FOUND", "Reservation not found.");
  const isStaff = actor.role !== Role.CUSTOMER;
  if (!isStaff && existing.userId !== actor.userId) throw new HttpError(404, "RESERVATION_NOT_FOUND", "Reservation not found.");
  if (input.status) {
    if (!isStaff) throw new HttpError(403, "FORBIDDEN", "Only staff can check in or complete a reservation.");
    if ((input.status === "OCCUPIED" && existing.status !== "RESERVED") || (input.status === "COMPLETED" && existing.status !== "OCCUPIED")) {
      throw new HttpError(409, "RESERVATION_STATUS_INVALID", "Reservations must be checked in before they can be completed.");
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Reservation" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const changed = await tx.reservation.updateMany({ where: { id, status: existing.status }, data: { status: input.status } });
      if (!changed.count) throw new HttpError(409, "RESERVATION_STATUS_INVALID", "This reservation has already changed.");
      if (input.status === "COMPLETED") await awardReservationPoints(tx, id);
      return tx.reservation.findUniqueOrThrow({ where: { id }, include: { restaurant: { select: { slug: true } }, table: { select: { label: true } } } });
    });
    return mapReservation(updated);
  }
  if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(existing.status)) throw new HttpError(409, "RESERVATION_CLOSED", "This reservation can no longer be changed.");
  if (existing.status === "OCCUPIED") throw new HttpError(409, "RESERVATION_OCCUPIED", "An occupied table must be completed by staff before it can be changed.");
  const restaurant = input.restaurantId ? await resolveRestaurant(input.restaurantId) : existing.restaurant;
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const currentLocalTime = restaurantTimeFields(existing.startAt);
  const startAt = validateReservationSlot(input.date ?? currentLocalTime.date, input.time ?? currentLocalTime.time);
  const endAt = new Date(startAt.getTime() + RESERVATION_SLOT_MINUTES * 60_000);
  const tableId = input.tableId ?? existing.tableId;
  const partySize = input.partySize ?? existing.partySize;
  const cutoff = noShowCutoff();

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string; capacity: number }>>`
      SELECT "id", "capacity"
      FROM "RestaurantTable"
      WHERE "id" = ${tableId}::uuid AND "restaurantId" = ${restaurant.id}::uuid AND "isActive" = true
      FOR UPDATE
    `;
    const table = locked[0];
    if (!table || table.capacity < partySize) throw new HttpError(409, "TABLE_NOT_AVAILABLE", "This table cannot seat the requested party.");
    const current = await tx.reservation.findUnique({ where: { id }, select: { status: true } });
    if (!current || current.status !== "RESERVED") throw new HttpError(409, "RESERVATION_CLOSED", "This reservation can no longer be changed.");
    const conflict = await tx.reservation.findFirst({ where: { id: { not: id }, tableId: table.id, status: { in: ["RESERVED", "OCCUPIED"] }, AND: [activeReservationFilter(cutoff), { startAt: { lt: endAt }, endAt: { gt: startAt } }] }, select: { id: true } });
    if (conflict) throw new HttpError(409, "TABLE_JUST_BOOKED", "That table is no longer available for this time.");
    const changed = await tx.reservation.updateMany({ where: { id, status: "RESERVED" }, data: { restaurantId: restaurant.id, tableId: table.id, partySize, startAt, endAt, guestName: input.guestName?.trim() || existing.guestName } });
    if (!changed.count) throw new HttpError(409, "RESERVATION_CLOSED", "This reservation has already changed.");
    return tx.reservation.findUniqueOrThrow({ where: { id }, include: { restaurant: { select: { slug: true } }, table: { select: { label: true } } } });
  }, { timeout: 15_000, maxWait: 10_000 });
  return mapReservation(updated);
}

export async function cancelReservation(actor: Actor, id: string) {
  const existing = await prisma.reservation.findUnique({ where: { id } });
  if (!existing || (actor.role === Role.CUSTOMER && existing.userId !== actor.userId)) throw new HttpError(404, "RESERVATION_NOT_FOUND", "Reservation not found.");
  if (existing.status !== "RESERVED") throw new HttpError(409, "RESERVATION_CLOSED", "Only an unseated reservation can be cancelled.");
  const changed = await prisma.reservation.updateMany({ where: { id, status: "RESERVED" }, data: { status: "CANCELLED" } });
  if (!changed.count) throw new HttpError(409, "RESERVATION_CLOSED", "This reservation has already changed.");
  const table = await prisma.restaurantTable.findUnique({ where: { id: existing.tableId }, select: { capacity: true } });
  if (table) {
    const next = await prisma.waitlistEntry.findFirst({ where: { restaurantId: existing.restaurantId, requestedFor: existing.startAt, partySize: { lte: table.capacity }, status: "WAITING" }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (next) await prisma.waitlistEntry.updateMany({ where: { id: next.id, status: "WAITING" }, data: { status: "NOTIFIED" } });
  }
  return { ok: true };
}

export async function updateTableReservationStatus(id: string, status: "OCCUPIED" | "COMPLETED") {
  const reservation = await prisma.reservation.update({ where: { id }, data: { status } });
  return reservation;
}

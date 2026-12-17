import { Router } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import { authenticate } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination } from "../lib/pagination";
import { prisma } from "../lib/prisma";
import { availableTables, cancelReservation, createReservation, listReservations, updateReservation, validateReservationSlot } from "../services/reservations.service";

export const reservationRoutes = Router();
export const tableRoutes = Router();
export const waitlistRoutes = Router();
const staffRoles: Role[] = [Role.ADMIN, Role.MANAGER, Role.STAFF];

const waitlistSchema = z.object({
  restaurantId: z.string().min(1),
  guestName: z.string().trim().min(2).max(80).optional(),
  partySize: z.coerce.number().int().min(1).max(30),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});
const waitlistStatusSchema = z.object({ status: z.enum(["NOTIFIED", "SEATED", "CANCELLED"]) });

waitlistRoutes.use(authenticate);
waitlistRoutes.get("/", asyncHandler(async (request, response) => {
  const customer = request.auth!.role === Role.CUSTOMER;
  const restaurantKey = typeof request.query.restaurantId === "string" ? request.query.restaurantId : undefined;
  const restaurant = restaurantKey ? await prisma.restaurant.findUnique({ where: { slug: restaurantKey }, select: { id: true } }) : null;
  if (restaurantKey && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  if (!customer && !staffRoles.includes(request.auth!.role)) throw new HttpError(403, "FORBIDDEN", "You cannot view the waitlist.");
  const entries = await prisma.waitlistEntry.findMany({
    where: { ...(customer ? { userId: request.auth!.userId } : {}), ...(restaurant ? { restaurantId: restaurant.id } : {}), ...(request.query.status ? { status: String(request.query.status) as "WAITING" | "NOTIFIED" | "SEATED" | "CANCELLED" } : {}) },
    orderBy: [{ requestedFor: "asc" }, { createdAt: "asc" }],
    take: customer ? 30 : 200,
    include: { restaurant: { select: { slug: true, name: true } } },
  });
  response.json({ entries: entries.map(({ restaurant: outlet, ...entry }) => ({ ...entry, restaurantId: outlet.slug, restaurantName: outlet.name, requestedFor: entry.requestedFor.toISOString() })) });
}));

waitlistRoutes.post("/", validateBody(waitlistSchema), asyncHandler(async (request, response) => {
  if (request.auth!.role !== Role.CUSTOMER) throw new HttpError(403, "FORBIDDEN", "Only customers can join the guest waitlist.");
  const input = request.body as z.infer<typeof waitlistSchema>;
  const requestedFor = validateReservationSlot(input.date, input.time);
  const available = await availableTables({ restaurantId: input.restaurantId, date: input.date, time: input.time, partySize: input.partySize });
  if (available.tables.length) throw new HttpError(409, "TABLES_AVAILABLE", "A table is available for that time. Reserve it directly instead.");
  const profile = await prisma.customer.findUnique({ where: { userId: request.auth!.userId }, select: { phone: true } });
  const restaurant = await prisma.restaurant.findUnique({ where: { slug: input.restaurantId }, select: { id: true } });
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const entry = await prisma.waitlistEntry.create({ data: { userId: request.auth!.userId, restaurantId: restaurant.id, guestName: input.guestName?.trim() || request.auth!.name, phone: profile?.phone ?? null, partySize: input.partySize, requestedFor } });
  response.status(201).json({ entry: { ...entry, restaurantId: input.restaurantId, requestedFor: entry.requestedFor.toISOString() } });
}));

waitlistRoutes.patch("/:id", validateBody(waitlistStatusSchema), asyncHandler(async (request, response) => {
  const requested = request.body.status as "NOTIFIED" | "SEATED" | "CANCELLED";
  const customer = request.auth!.role === Role.CUSTOMER;
  if (customer && requested !== "CANCELLED") throw new HttpError(403, "WAITLIST_STATUS_FORBIDDEN", "Customers can only leave the waitlist.");
  if (!customer && !staffRoles.includes(request.auth!.role)) throw new HttpError(403, "FORBIDDEN", "You cannot manage the waitlist.");
  const changed = await prisma.waitlistEntry.updateMany({ where: { id: request.params.id, ...(customer ? { userId: request.auth!.userId, status: { in: ["WAITING", "NOTIFIED"] } } : { status: { in: ["WAITING", "NOTIFIED"] } }) }, data: { status: requested } });
  if (!changed.count) throw new HttpError(404, "WAITLIST_ENTRY_NOT_FOUND", "This waitlist entry is no longer active.");
  const entry = await prisma.waitlistEntry.findUniqueOrThrow({ where: { id: request.params.id }, include: { restaurant: { select: { slug: true, name: true } } } });
  response.json({ entry: { ...entry, restaurantId: entry.restaurant.slug, restaurantName: entry.restaurant.name, requestedFor: entry.requestedFor.toISOString() } });
}));

const bookingSchema = z.object({
  restaurantId: z.string().min(1), tableId: z.string().uuid(), partySize: z.coerce.number().int().min(1).max(30),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/), guestName: z.string().trim().max(80).optional(),
});
const patchSchema = z.object({
  restaurantId: z.string().min(1).optional(), tableId: z.string().uuid().optional(), partySize: z.coerce.number().int().min(1).max(30).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), time: z.string().regex(/^\d{2}:\d{2}$/).optional(), guestName: z.string().trim().max(80).optional(),
  status: z.enum(["OCCUPIED", "COMPLETED"]).optional(),
}).refine((value) => value.status || Object.keys(value).length > 0, "Provide a change.");

tableRoutes.use(authenticate);
tableRoutes.get("/availability", asyncHandler(async (request, response) => {
  const restaurantId = String(request.query.restaurantId ?? "");
  const date = String(request.query.date ?? "");
  const time = String(request.query.time ?? "");
  const partySize = Number(request.query.partySize);
  if (!restaurantId || !date || !time || !Number.isInteger(partySize) || partySize < 1 || partySize > 30) throw new HttpError(400, "AVAILABILITY_FILTERS_INVALID", "Provide restaurantId, date, time, and a valid partySize.");
  response.json(await availableTables({ restaurantId, date, time, partySize, excludeReservationId: request.query.excludeReservationId ? String(request.query.excludeReservationId) : undefined }));
}));

reservationRoutes.use(authenticate);
reservationRoutes.get("/", asyncHandler(async (request, response) => {
  const { page, limit, skip } = pagination(request, 50, 200);
  const result = await listReservations({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.query.restaurantId ? String(request.query.restaurantId) : undefined, page, limit, skip);
  response.json(result);
}));

reservationRoutes.post("/", validateBody(bookingSchema), asyncHandler(async (request, response) => {
  const reservation = await createReservation({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.body);
  response.status(201).json({ reservation });
}));

reservationRoutes.patch("/:id", validateBody(patchSchema), asyncHandler(async (request, response) => {
  const reservation = await updateReservation({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id, request.body);
  response.json({ reservation });
}));

reservationRoutes.delete("/:id", asyncHandler(async (request, response) => {
  await cancelReservation({ userId: request.auth!.userId, role: request.auth!.role, name: request.auth!.name }, request.params.id);
  response.json({ ok: true });
}));

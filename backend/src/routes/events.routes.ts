import { Router } from "express";
import { randomUUID } from "node:crypto";
import { Role } from "@prisma/client";
import { z } from "zod";
import { loadJose } from "../lib/jose-loader";
import { jwtSecret } from "../lib/jwt-secret";
import { authenticate } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { orderEvents } from "../lib/events";
import { prisma } from "../lib/prisma";
import { parseRestaurantLocalTime } from "../services/reservations.service";
import { resolveRestaurant } from "./restaurant.routes";

export const eventsRoutes = Router();
const staffRoles: Role[] = [Role.ADMIN, Role.MANAGER, Role.STAFF];

const bookingSchema = z.object({
  restaurantId: z.string().min(1),
  eventType: z.enum(["SUPPER_CLUB", "TASTING", "LONG_LUNCH", "PRIVATE_DINING"]),
  occasion: z.string().trim().min(2).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.coerce.number().int().min(2).max(200),
  notes: z.string().trim().max(700).optional().default(""),
});
const bookingStatusSchema = z.object({ status: z.enum(["CONFIRMED", "DECLINED", "CANCELLED"]) });

eventsRoutes.get("/bookings", authenticate, asyncHandler(async (request, response) => {
  const isCustomer = request.auth!.role === Role.CUSTOMER;
  if (!isCustomer && !staffRoles.includes(request.auth!.role)) throw new HttpError(403, "FORBIDDEN", "You cannot view event requests.");
  const restaurant = request.query.restaurantId ? await resolveRestaurant(String(request.query.restaurantId)) : null;
  if (request.query.restaurantId && !restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const inquiries = await prisma.eventInquiry.findMany({
    where: { ...(isCustomer ? { userId: request.auth!.userId } : {}), ...(restaurant ? { restaurantId: restaurant.id } : {}), ...(request.query.status ? { status: String(request.query.status) as "REQUESTED" | "CONFIRMED" | "DECLINED" | "CANCELLED" } : {}) },
    orderBy: [{ requestedFor: "asc" }, { createdAt: "desc" }], take: isCustomer ? 30 : 200,
    include: { restaurant: { select: { slug: true, name: true } } },
  });
  response.json({ inquiries: inquiries.map(({ restaurant: outlet, ...inquiry }) => ({ ...inquiry, restaurantId: outlet.slug, restaurantName: outlet.name, requestedFor: inquiry.requestedFor.toISOString() })) });
}));

eventsRoutes.post("/bookings", authenticate, validateBody(bookingSchema), asyncHandler(async (request, response) => {
  if (request.auth!.role !== Role.CUSTOMER) throw new HttpError(403, "FORBIDDEN", "Only customers can request an event booking.");
  const input = request.body as z.infer<typeof bookingSchema>;
  const requestedFor = parseRestaurantLocalTime(input.date, input.time);
  if (requestedFor.getTime() <= Date.now()) throw new HttpError(400, "EVENT_DATE_IN_PAST", "Choose a future date for your event.");
  const restaurant = await resolveRestaurant(input.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const inquiry = await prisma.eventInquiry.create({ data: { userId: request.auth!.userId, restaurantId: restaurant.id, eventType: input.eventType, occasion: input.occasion, requestedFor, guestCount: input.guestCount, notes: input.notes }, include: { restaurant: { select: { slug: true, name: true } } } });
  response.status(201).json({ inquiry: { ...inquiry, restaurantId: restaurant.slug, restaurantName: restaurant.name, requestedFor: inquiry.requestedFor.toISOString() } });
}));

eventsRoutes.patch("/bookings/:id", authenticate, validateBody(bookingStatusSchema), asyncHandler(async (request, response) => {
  const status = request.body.status as "CONFIRMED" | "DECLINED" | "CANCELLED";
  const isCustomer = request.auth!.role === Role.CUSTOMER;
  if (isCustomer && status !== "CANCELLED") throw new HttpError(403, "EVENT_STATUS_FORBIDDEN", "Customers can only cancel their own request.");
  if (!isCustomer && !staffRoles.includes(request.auth!.role)) throw new HttpError(403, "FORBIDDEN", "You cannot manage event requests.");
  const changed = await prisma.eventInquiry.updateMany({ where: { id: request.params.id, ...(isCustomer ? { userId: request.auth!.userId, status: "REQUESTED" } : { status: "REQUESTED" }) }, data: { status } });
  if (!changed.count) throw new HttpError(404, "EVENT_INQUIRY_NOT_FOUND", "This event request is no longer open.");
  const inquiry = await prisma.eventInquiry.findUniqueOrThrow({ where: { id: request.params.id }, include: { restaurant: { select: { slug: true, name: true } } } });
  response.json({ inquiry: { ...inquiry, restaurantId: inquiry.restaurant.slug, restaurantName: inquiry.restaurant.name, requestedFor: inquiry.requestedFor.toISOString() } });
}));

const accessSecret = () => jwtSecret("JWT_ACCESS_SECRET");

eventsRoutes.post("/token", authenticate, validateBody(z.object({ restaurantId: z.string().min(1) })), asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.body.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const { SignJWT } = await loadJose();
  const token = await new SignJWT({ tokenType: "order-events", restaurantId: restaurant.slug, role: request.auth!.role })
    .setProtectedHeader({ alg: "HS256" }).setSubject(request.auth!.userId).setJti(randomUUID()).setIssuedAt().setExpirationTime("60s").sign(accessSecret());
  response.json({ token, expiresIn: 60, stream: !process.env.VERCEL });
}));

eventsRoutes.get("/stream", asyncHandler(async (request, response) => {
  const token = String(request.query.token ?? "");
  if (!token) throw new HttpError(401, "EVENT_TOKEN_REQUIRED", "Request a short-lived event token first.");
  let restaurantId = "";
  let userId = "";
  let role = "";
  try {
    const { jwtVerify } = await loadJose();
    const { payload } = await jwtVerify(token, accessSecret(), { algorithms: ["HS256"] });
    if (payload.tokenType !== "order-events" || typeof payload.restaurantId !== "string" || typeof payload.sub !== "string" || typeof payload.role !== "string") throw new Error("wrong token scope");
    restaurantId = payload.restaurantId;
    userId = payload.sub;
    role = payload.role;
  } catch {
    throw new HttpError(401, "EVENT_TOKEN_INVALID", "Request a new event token.");
  }
  response.status(200);
  response.setHeader("Content-Type", "text/event-stream");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  response.flushHeaders();
  if (process.env.VERCEL) {
    response.write(`retry: 30000\nevent: ready\ndata: ${JSON.stringify({ restaurantId, mode: "poll" })}\n\n`);
    response.end();
    return;
  }
  response.write(`event: ready\ndata: ${JSON.stringify({ restaurantId })}\n\n`);
  const send = (event: { userId: string; [key: string]: unknown }) => {
    const data = role === "CUSTOMER" && event.userId !== userId
      ? { restaurantId, queueChanged: true }
      : event;
    response.write(`event: order\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const channel = `restaurant:${restaurantId}`;
  orderEvents.on(channel, send);
  const heartbeat = setInterval(() => response.write(": keep-alive\n\n"), 25_000);
  request.on("close", () => { clearInterval(heartbeat); orderEvents.off(channel, send); response.end(); });
}));

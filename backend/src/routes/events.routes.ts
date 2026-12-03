import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { loadJose } from "../lib/jose-loader";
import { authenticate } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { orderEvents } from "../lib/events";
import { resolveRestaurant } from "./restaurant.routes";

export const eventsRoutes = Router();

function accessSecret() {
  const value = process.env.JWT_ACCESS_SECRET;
  if (value && /^(replace|change|your-)/i.test(value)) throw new Error("JWT_ACCESS_SECRET must be a random secret.");
  if (!value || value.length < 32) throw new Error("JWT_ACCESS_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

eventsRoutes.post("/token", authenticate, validateBody(z.object({ restaurantId: z.string().min(1) })), asyncHandler(async (request, response) => {
  const restaurant = await resolveRestaurant(request.body.restaurantId);
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.");
  const { SignJWT } = await loadJose();
  const token = await new SignJWT({ tokenType: "order-events", restaurantId: restaurant.slug, role: request.auth!.role })
    .setProtectedHeader({ alg: "HS256" }).setSubject(request.auth!.userId).setJti(randomUUID()).setIssuedAt().setExpirationTime("60s").sign(accessSecret());
  response.json({ token, expiresIn: 60 });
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

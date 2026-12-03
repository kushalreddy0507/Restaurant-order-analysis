import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { pagination } from "../lib/pagination";
import { availableTables, cancelReservation, createReservation, listReservations, updateReservation } from "../services/reservations.service";

export const reservationRoutes = Router();
export const tableRoutes = Router();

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

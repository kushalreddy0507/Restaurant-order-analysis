import { Router } from "express";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError, validateBody } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { createGiftCode, decryptGiftCode, encryptGiftCode, hashGiftCode } from "../services/gift-card.service";

export const giftCardRoutes = Router();
giftCardRoutes.use(authenticate);

const createSchema = z.object({
  amount: z.coerce.number().min(500).max(25_000).refine((value) => Number.isFinite(value) && Math.round(value * 100) === value * 100),
  recipientName: z.string().trim().min(2).max(100),
  recipientEmail: z.string().trim().email().max(160).optional().or(z.literal("")),
  message: z.string().trim().max(240).optional().default(""),
});

giftCardRoutes.get("/me", requireRole(Role.CUSTOMER), asyncHandler(async (request, response) => {
  const cards = await prisma.giftCard.findMany({ where: { purchaserId: request.auth!.userId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, codeCipher: true, amount: true, balance: true, recipientName: true, recipientEmail: true, message: true, status: true, createdAt: true, activatedAt: true } });
  response.json({ giftCards: cards.map(({ codeCipher, ...card }) => ({ ...card, amount: Number(card.amount), balance: Number(card.balance), code: ["ACTIVE", "REDEEMED"].includes(card.status) ? decryptGiftCode(codeCipher) : undefined })) });
}));

giftCardRoutes.post("/", requireRole(Role.CUSTOMER), validateBody(createSchema), asyncHandler(async (request, response) => {
  const input = request.body as z.infer<typeof createSchema>;
  const code = createGiftCode();
  const amount = new Prisma.Decimal(input.amount.toFixed(2));
  const card = await prisma.giftCard.create({ data: { codeHash: hashGiftCode(code), codeCipher: encryptGiftCode(code), purchaserId: request.auth!.userId, amount, balance: amount, recipientName: input.recipientName, recipientEmail: input.recipientEmail || null, message: input.message } });
  response.status(201).json({ giftCard: { id: card.id, amount: Number(card.amount), balance: Number(card.balance), recipientName: card.recipientName, status: card.status, createdAt: card.createdAt }, message: "Gift card request sent. The Mise team will confirm payment and activate its code." });
}));

giftCardRoutes.post("/check", requireRole(Role.CUSTOMER), validateBody(z.object({ code: z.string().trim().min(8).max(40), total: z.coerce.number().nonnegative().max(1_000_000) })), asyncHandler(async (request, response) => {
  const code = hashGiftCode(request.body.code as string);
  const card = await prisma.giftCard.findUnique({ where: { codeHash: code }, select: { balance: true, status: true } });
  if (!card || card.status !== "ACTIVE" || card.balance.lessThanOrEqualTo(0)) throw new HttpError(404, "GIFT_CARD_UNAVAILABLE", "That gift card code is not active or has no balance remaining.");
  const balance = Number(card.balance);
  response.json({ balance, applied: Math.min(balance, Number(request.body.total)), remainingDue: Math.max(0, Number(request.body.total) - balance) });
}));

giftCardRoutes.get("/", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (_request, response) => {
  const cards = await prisma.giftCard.findMany({ orderBy: [{ status: "asc" }, { createdAt: "asc" }], take: 200, select: { id: true, amount: true, balance: true, recipientName: true, recipientEmail: true, message: true, status: true, createdAt: true, purchaser: { select: { name: true, email: true } } } });
  response.json({ giftCards: cards.map(({ purchaser, ...card }) => ({ ...card, amount: Number(card.amount), balance: Number(card.balance), purchaserName: purchaser.name, purchaserEmail: purchaser.email })) });
}));

giftCardRoutes.patch("/:id/activate", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  const changed = await prisma.giftCard.updateMany({ where: { id: request.params.id, status: "PENDING" }, data: { status: "ACTIVE", activatedAt: new Date() } });
  if (!changed.count) throw new HttpError(409, "GIFT_CARD_NOT_PENDING", "This gift card has already been handled.");
  const card = await prisma.giftCard.findUniqueOrThrow({ where: { id: request.params.id }, select: { id: true, amount: true, status: true } });
  response.json({ giftCard: { ...card, amount: Number(card.amount) } });
}));

giftCardRoutes.patch("/:id/cancel", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (request, response) => {
  const changed = await prisma.giftCard.updateMany({ where: { id: request.params.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (!changed.count) throw new HttpError(409, "GIFT_CARD_NOT_PENDING", "Only an unactivated gift card request can be cancelled.");
  response.json({ ok: true });
}));

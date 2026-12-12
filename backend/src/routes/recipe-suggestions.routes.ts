import { Router } from "express";
import { Role } from "@prisma/client";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, validateBody } from "../lib/errors";
import { prisma } from "../lib/prisma";

export const recipeSuggestionRoutes = Router();

const suggestionSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  recipeName: z.string().trim().min(3).max(140),
  phone: z.string().trim().refine((value) => {
    const digits = value.replace(/\D/g, "");
    return /^\+?[0-9\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
  }, "Enter a valid phone number with 7–15 digits."),
});

const suggestionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (request) => request.auth?.userId ?? request.ip ?? "unknown",
  message: { error: { code: "SUGGESTION_RATE_LIMITED", message: "You have sent several suggestions. Please try again later." } },
});

recipeSuggestionRoutes.get(
  "/",
  authenticate,
  requireRole(Role.ADMIN, Role.MANAGER),
  asyncHandler(async (_request, response) => {
    const suggestions = await prisma.recipeSuggestion.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, customerName: true, city: true, recipeName: true, phone: true, createdAt: true },
    });
    response.json({ suggestions });
  }),
);
recipeSuggestionRoutes.post(
  "/",
  authenticate,
  requireRole(Role.CUSTOMER),
  suggestionLimiter,
  validateBody(suggestionSchema),
  asyncHandler(async (request, response) => {
    const suggestion = await prisma.recipeSuggestion.create({
      data: { ...request.body, userId: request.auth!.userId },
      select: { id: true, recipeName: true, createdAt: true },
    });
    response.status(201).json({ suggestion, message: "Recipe suggestion saved." });
  }),
);

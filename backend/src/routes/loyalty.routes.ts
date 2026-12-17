import { Router } from "express";
import { randomBytes } from "node:crypto";
import { Role } from "@prisma/client";
import { z } from "zod";
import { authenticate, requireRole } from "../middleware/auth";
import { asyncHandler, HttpError } from "../lib/errors";
import { prisma } from "../lib/prisma";

export const loyaltyRoutes = Router();
loyaltyRoutes.use(authenticate);

function tierFor(lifetimePoints: number) {
  if (lifetimePoints >= 5000) return { name: "Mise Black", next: null, nextAt: null };
  if (lifetimePoints >= 1000) return { name: "Mise Gold", next: "Mise Black", nextAt: 5000 };
  return { name: "Mise Member", next: "Mise Gold", nextAt: 1000 };
}

function localToday() {
  const match = /^([+-])([0-9]{2}):([0-9]{2})$/.exec(process.env.RESTAURANT_UTC_OFFSET ?? "+05:30");
  const offset = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 330;
  return new Date(Date.now() + offset * 60_000);
}

async function ensureCelebrationRewards(userId: string) {
  const customer = await prisma.customer.findUnique({ where: { userId }, select: { birthday: true, anniversary: true } });
  if (!customer) return;
  const today = localToday();
  const todayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const celebrations = [
    { type: "BIRTHDAY" as const, date: customer.birthday, title: "A birthday dessert, on Mise", description: "Enjoy a complimentary dessert with your next visit. Show this code to your Mise host." },
    { type: "ANNIVERSARY" as const, date: customer.anniversary, title: "A little anniversary treat", description: "Celebrate with a complimentary dessert at Mise. Show this code to your host." },
  ];
  for (const celebration of celebrations) {
    if (!celebration.date) continue;
    const month = celebration.date.getUTCMonth();
    const day = celebration.date.getUTCDate();
    for (const year of [today.getUTCFullYear(), today.getUTCFullYear() + 1]) {
      const occursAt = Date.UTC(year, month, day);
      const daysUntil = Math.round((occursAt - todayStart) / 86_400_000);
      if (daysUntil < -3 || daysUntil > 7) continue;
      const validFrom = new Date(occursAt);
      const expiresAt = new Date(occursAt + 7 * 86_400_000);
      const code = `MISE-${celebration.type === "BIRTHDAY" ? "BDAY" : "LOVE"}-${randomBytes(4).toString("hex").toUpperCase()}`;
      await prisma.loyaltyReward.upsert({
        where: { userId_type_period: { userId, type: celebration.type, period: year } },
        create: { userId, type: celebration.type, period: year, code, title: celebration.title, description: celebration.description, validFrom, expiresAt },
        update: {},
      });
    }
  }
  await prisma.loyaltyReward.updateMany({ where: { userId, status: "AVAILABLE", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
}

loyaltyRoutes.get("/me", requireRole(Role.CUSTOMER), asyncHandler(async (request, response) => {
  const account = await prisma.loyaltyAccount.upsert({ where: { userId: request.auth!.userId }, create: { userId: request.auth!.userId }, update: {}, select: { id: true, points: true, lifetimePoints: true } });
  await ensureCelebrationRewards(request.auth!.userId);
  const [transactions, rewards] = await Promise.all([
    prisma.loyaltyTransaction.findMany({ where: { accountId: account.id }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, points: true, type: true, description: true, createdAt: true } }),
    prisma.loyaltyReward.findMany({ where: { userId: request.auth!.userId, status: "AVAILABLE", expiresAt: { gte: new Date() } }, orderBy: { expiresAt: "asc" }, select: { id: true, code: true, type: true, title: true, description: true, validFrom: true, expiresAt: true } }),
  ]);
  const tier = tierFor(account.lifetimePoints);
  response.json({ account: { ...account, tier: tier.name, nextTier: tier.next, nextTierAt: tier.nextAt, progress: tier.nextAt ? Math.min(100, Math.round(account.lifetimePoints / tier.nextAt * 100)) : 100 }, transactions, rewards });
}));

loyaltyRoutes.get("/members", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (_request, response) => {
  const [totals, members] = await Promise.all([
    prisma.loyaltyAccount.aggregate({ _count: { id: true }, _sum: { points: true, lifetimePoints: true } }),
    prisma.loyaltyAccount.findMany({ orderBy: [{ lifetimePoints: "desc" }, { updatedAt: "desc" }], take: 100, include: { user: { select: { name: true, email: true } } } }),
  ]);
  response.json({ summary: { members: totals._count.id, pointsOutstanding: totals._sum.points ?? 0, lifetimePoints: totals._sum.lifetimePoints ?? 0 }, members: members.map(({ user, ...account }) => ({ ...account, name: user.name, email: user.email, tier: tierFor(account.lifetimePoints).name })) });
}));

loyaltyRoutes.get("/rewards", requireRole(Role.ADMIN, Role.MANAGER), asyncHandler(async (_request, response) => {
  const rewards = await prisma.loyaltyReward.findMany({ where: { status: "AVAILABLE", expiresAt: { gte: new Date() } }, orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }], take: 200, include: { user: { select: { name: true } } } });
  response.json({ rewards: rewards.map(({ user, ...reward }) => ({ ...reward, customerName: user.name })) });
}));

loyaltyRoutes.post("/rewards/redeem", requireRole(Role.ADMIN, Role.MANAGER, Role.STAFF), asyncHandler(async (request, response) => {
  const { code } = z.object({ code: z.string().trim().min(8).max(40) }).parse(request.body);
  const normalized = code.toUpperCase().replace(/\s/g, "");
  const changed = await prisma.loyaltyReward.updateMany({ where: { code: normalized, status: "AVAILABLE", validFrom: { lte: new Date() }, expiresAt: { gte: new Date() } }, data: { status: "REDEEMED", redeemedAt: new Date() } });
  if (!changed.count) throw new HttpError(404, "LOYALTY_REWARD_INVALID", "This reward code is invalid, already used, or expired.");
  const reward = await prisma.loyaltyReward.findUniqueOrThrow({ where: { code: normalized }, include: { user: { select: { name: true } } } });
  response.json({ reward: { id: reward.id, title: reward.title, customerName: reward.user.name, status: reward.status, redeemedAt: reward.redeemedAt } });
}));

import "./lib/env";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "./openapi";
import { errorHandler, notFound } from "./middleware/error-handler";
import { authRoutes } from "./routes/auth.routes";
import { restaurantRoutes, menuRoutes, favouriteRoutes } from "./routes/restaurant.routes";
import { tableRoutes, reservationRoutes, waitlistRoutes } from "./routes/reservation.routes";
import { orderRoutes, refundRoutes } from "./routes/order.routes";
import { adminRoutes } from "./routes/admin.routes";
import { analyticsRoutes } from "./routes/analytics.routes";
import { studioAnalyticsRoutes } from "./routes/studio-analytics.routes";
import { categoryRoutes } from "./routes/category.routes";
import { customerRoutes, customerProfileRoutes } from "./routes/customer.routes";
import { giftCardRoutes } from "./routes/gift-card.routes";
import { loyaltyRoutes } from "./routes/loyalty.routes";
import { paymentRoutes } from "./routes/payment.routes";
import { eventsRoutes } from "./routes/events.routes";
import { workspaceRoutes } from "./routes/workspace.routes";
import { recipeSuggestionRoutes } from "./routes/recipe-suggestions.routes";
import { asyncHandler, HttpError } from "./lib/errors";
import { loadJose } from "./lib/jose-loader";
import { prisma } from "./lib/prisma";

void loadJose().catch(() => undefined);

export const app = express();
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
const allowedOrigins = new Set([frontendUrl, "https://restaurant-order-analysis.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000"]);
const isAllowedOrigin = (origin?: string) => {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  if (process.env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
};

app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: (origin, callback) => callback(null, isAllowedOrigin(origin)), credentials: true, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Authorization", "Content-Type"] }));
app.use(compression({ threshold: 1024 }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
morgan.token("safe-url", (request) => (request.url ?? "").replace(/([?&]token=)[^&]*/g, "$1[redacted]"));
app.use(morgan(":method :safe-url :status :res[content-length] - :response-time ms"));

const healthCheck = asyncHandler(async (_request, response) => {
  await prisma.$queryRaw`SELECT 1`;
  response.json({ status: "ok", service: "restaurant-order-api", database: "connected", timestamp: new Date().toISOString() });
});
app.get("/health", healthCheck);
app.get("/api/v1/health", healthCheck);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument, { explorer: true, customSiteTitle: "Mise API Reference" }));
app.get("/api-docs/openapi.json", (_request, response) => response.json(openApiDocument));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (request) => request.path === "/me" || request.path === "/refresh" || request.path === "/logout",
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts. Try again later." } },
});
const sameOriginAuth: express.RequestHandler = (request, _response, next) => {
  const origin = request.header("origin");
  const host = request.header("x-forwarded-host") ?? request.header("host");
  let sameHost = false;
  try { sameHost = Boolean(host && origin && new URL(origin).host === host); } catch { /* Invalid Origin values fail the configured-origin check below. */ }
  if (origin && !isAllowedOrigin(origin) && !sameHost) return next(new HttpError(403, "ORIGIN_NOT_ALLOWED", "This request origin is not allowed."));
  next();
};
const api = express.Router();
api.use("/auth/refresh", sameOriginAuth);
api.use("/auth/logout", sameOriginAuth);
api.use("/auth", authLimiter, authRoutes);
api.use("/restaurants", restaurantRoutes);
api.use("/menu", menuRoutes);
api.use("/favourites", favouriteRoutes);
api.use("/tables", tableRoutes);
api.use("/reservations/waitlist", waitlistRoutes);
api.use("/reservations", reservationRoutes);
api.use("/orders", orderRoutes);
api.use("/payments", paymentRoutes);
api.use("/categories", categoryRoutes);
api.use("/customers", customerProfileRoutes);
api.use("/customers", customerRoutes);
api.use("/gift-cards", giftCardRoutes);
api.use("/loyalty", loyaltyRoutes);
api.use("/refunds", refundRoutes);
api.use("/admin", adminRoutes);
api.use("/analytics", studioAnalyticsRoutes);
api.use("/analytics", analyticsRoutes);
api.use("/events", eventsRoutes);
api.use("/workspace", workspaceRoutes);
api.use("/recipe-suggestions", recipeSuggestionRoutes);
app.use("/api/v1", api);
app.use(notFound);
app.use(errorHandler);

export default app;


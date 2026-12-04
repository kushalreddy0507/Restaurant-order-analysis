import "dotenv/config";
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
import { tableRoutes, reservationRoutes } from "./routes/reservation.routes";
import { orderRoutes, refundRoutes } from "./routes/order.routes";
import { adminRoutes } from "./routes/admin.routes";
import { analyticsRoutes } from "./routes/analytics.routes";
import { eventsRoutes } from "./routes/events.routes";
import { asyncHandler, HttpError } from "./lib/errors";
import { prisma } from "./lib/prisma";

export const app = express();
const frontendUrl = process.env.FRONTEND_URL || "http://127.0.0.1:3000";

app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: frontendUrl, credentials: true, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Authorization", "Content-Type"] }));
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

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts. Try again later." } } });
const sameOriginAuth: express.RequestHandler = (request, _response, next) => {
  const origin = request.header("origin");
  if (origin && origin !== frontendUrl) return next(new HttpError(403, "ORIGIN_NOT_ALLOWED", "This request origin is not allowed."));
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
api.use("/reservations", reservationRoutes);
api.use("/orders", orderRoutes);
api.use("/refunds", refundRoutes);
api.use("/admin", adminRoutes);
api.use("/analytics", analyticsRoutes);
api.use("/events", eventsRoutes);
app.use("/api/v1", api);
app.use(notFound);
app.use(errorHandler);

export default app;


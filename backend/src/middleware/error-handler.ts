import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../lib/errors";

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "The requested endpoint was not found." } });
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (response.headersSent) return;
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } });
    return;
  }
  const prismaConnectionCode = error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code
    : typeof error === "object" && error !== null && "errorCode" in error && typeof error.errorCode === "string"
      ? error.errorCode
      : undefined;
  if (["P1000", "P1001", "P1002", "P1008", "P1010", "P1017", "P2024"].includes(prismaConnectionCode ?? "")) {
    response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The restaurant service is temporarily unable to reach its database. Please retry shortly." } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      response.status(409).json({ error: { code: "CONFLICT", message: "A record with those details already exists." } });
      return;
    }
    if (error.code === "P2025") {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "The requested record was not found." } });
      return;
    }
    if (error.code === "P2034") {
      response.status(409).json({ error: { code: "TRANSACTION_CONFLICT", message: "This record changed at the same time. Please retry." } });
      return;
    }
  }
  console.error("Unhandled API error", error);
  response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." } });
};

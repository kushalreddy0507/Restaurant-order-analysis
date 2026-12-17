import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { HttpError } from "../lib/errors";

function encryptionKey() {
  const secret = process.env.GIFT_CARD_SECRET || process.env.AUTH_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) throw new HttpError(500, "GIFT_CARD_SECRET_MISSING", "Gift card encryption is not configured.");
  return createHash("sha256").update(secret).digest();
}

export function normalizeGiftCode(value: string) {
  return value.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function hashGiftCode(value: string) {
  return createHash("sha256").update(normalizeGiftCode(value)).digest("hex");
}

export function createGiftCode() {
  const value = randomBytes(8).toString("hex").toUpperCase();
  return `MISE-${value.slice(0, 4)}-${value.slice(4, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}`;
}

export function encryptGiftCode(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptGiftCode(value: string) {
  const [iv, tag, encrypted] = value.split(".");
  if (!iv || !tag || !encrypted) throw new HttpError(500, "GIFT_CARD_CODE_INVALID", "This gift card code cannot be recovered.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}

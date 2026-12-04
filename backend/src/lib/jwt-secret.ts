import { createHmac } from "node:crypto";

type JwtSecretName = "JWT_ACCESS_SECRET" | "JWT_REFRESH_SECRET";

export function jwtSecret(name: JwtSecretName) {
  const configured = process.env[name];
  if (configured) {
    if (configured.length < 32 || /^(replace|change|your-)/i.test(configured)) throw new Error(`${name} must be a random secret of at least 32 characters.`);
    return new TextEncoder().encode(configured);
  }

  const rootSecret = process.env.AUTH_SECRET;
  if (!rootSecret || rootSecret.length < 32 || /^(replace|change|your-)/i.test(rootSecret)) {
    throw new Error(`${name} must be configured, or provide a random AUTH_SECRET of at least 32 characters.`);
  }
  return createHmac("sha256", rootSecret).update(`restaurant-studio:${name}`).digest();
}

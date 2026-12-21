import { createHash } from "node:crypto";

/**
 * The visitor's IP address. On Cloudflare, cf-connecting-ip is set by Cloudflare
 * and cannot be forged by the client, unlike the first x-forwarded-for entry.
 * x-forwarded-for is only a fallback for local development.
 */
export function clientIp(h: Headers): string {
  return h.get("cf-connecting-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Salted hash so raw IP addresses are never stored. */
export function rateLimitKey(scope: string, ip: string, salt: string): string {
  return `${scope}:${createHash("sha256").update(`${salt}:${ip}`).digest("hex")}`;
}

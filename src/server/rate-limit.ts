import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { serverEnv } from "@/server/env";
import { createServiceClient } from "@/server/supabase/service";

/** First address in x-forwarded-for (set by Vercel), else x-real-ip. */
export function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Salted hash so raw IP addresses are never stored. */
export function rateLimitKey(scope: string, ip: string, salt: string): string {
  return `${scope}:${createHash("sha256").update(`${salt}:${ip}`).digest("hex")}`;
}

/** Returns true if the request may proceed. Fails closed if the check errors. */
export async function allowRequest(scope: string, max = 5, windowSeconds = 600): Promise<boolean> {
  const key = rateLimitKey(scope, clientIp(await headers()), serverEnv.rateLimitSalt());
  const { data, error } = await createServiceClient().rpc("hit_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit check failed", error.message);
    return false;
  }
  return data === true;
}

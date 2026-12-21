import "server-only";
import { headers } from "next/headers";
import { clientIp, rateLimitKey } from "@/lib/request-ip";
import { serverEnv } from "@/server/env";
import { createServiceClient } from "@/server/supabase/service";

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

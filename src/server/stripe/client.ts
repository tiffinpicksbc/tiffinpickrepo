import "server-only";
import { isTestModeKey, toStripeForm } from "@/lib/stripe/form";
import { serverEnv } from "@/server/env";

export class StripeNotConfigured extends Error {}

/** Stripe is set up on this deployment with a test-mode key. Live keys are refused (founder's rule). */
export function stripeReady() {
  const key = serverEnv.stripeSecretKey();
  return !!key && isTestModeKey(key);
}

/** Stripe API version for v2 endpoints (JSON bodies). Matches the stripe-node release we read the types from. */
export const STRIPE_V2_VERSION = "2026-12-16.endive";

function secretKey() {
  const key = serverEnv.stripeSecretKey();
  if (!key) throw new StripeNotConfigured("STRIPE_SECRET_KEY is not set");
  if (!isTestModeKey(key)) throw new StripeNotConfigured("Only Stripe test-mode keys are allowed");
  return key;
}

/** Calls a Stripe v2 endpoint (JSON in and out), such as /v2/core/accounts. */
export async function stripeV2<T = Record<string, unknown>>(
  method: "GET" | "POST",
  path: string,
  body?: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<T> {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
      "Stripe-Version": STRIPE_V2_VERSION,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok)
    throw new Error(`Stripe ${method} ${path} failed: ${json.error?.message ?? response.status}`);
  return json;
}

/** Calls the Stripe v1 API with fetch (works on Workers). Throws with Stripe's message on errors. */
export async function stripe<T = Record<string, unknown>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Record<string, unknown> = {},
  idempotencyKey?: string,
): Promise<T> {
  const key = secretKey();
  const body = toStripeForm(params as Parameters<typeof toStripeForm>[0]);
  const url = `https://api.stripe.com/v1${path}${method === "GET" && body ? `?${body}` : ""}`;
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": "2025-03-31.basil",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "GET" ? undefined : body,
  });
  const json = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok)
    throw new Error(`Stripe ${method} ${path} failed: ${json.error?.message ?? response.status}`);
  return json;
}

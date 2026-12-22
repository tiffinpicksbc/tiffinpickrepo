import "server-only";
import Stripe from "stripe";
import { isTestModeKey, isTestPublishableKey, STRIPE_API_VERSION } from "@/lib/stripe/account";
import { serverEnv } from "@/server/env";

export class StripeNotConfigured extends Error {}

/** Stripe is set up on this deployment with a sandbox key. Live keys are refused (founder's rule). */
export function stripeReady() {
  const key = serverEnv.stripeSecretKey();
  const publishable = serverEnv.stripePublishableKey();
  return !!key && isTestModeKey(key) && !!publishable && isTestPublishableKey(publishable);
}

let client: Stripe | null = null;

/**
 * The one Stripe client: official SDK, fetch transport (Cloudflare Workers), pinned API version. Network errors
 * and 409/429/5xx responses are retried with exponential backoff by the SDK.
 */
export function stripe(): Stripe {
  const key = serverEnv.stripeSecretKey();
  if (!key) throw new StripeNotConfigured("STRIPE_SECRET_KEY is not set");
  if (!isTestModeKey(key)) throw new StripeNotConfigured("Only Stripe sandbox keys are allowed");
  client ??= new Stripe(key, {
    apiVersion: STRIPE_API_VERSION,
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 3,
    appInfo: { name: "Tiffin Picks", url: "https://tiffinpicks.ca" },
  });
  return client;
}

export const cryptoProvider = Stripe.createSubtleCryptoProvider();

import { handleStripeWebhook } from "@/server/stripe/webhook";

/**
 * Stripe thin (v2) events, such as v2.core.account[...] status changes. Stripe sends snapshot and thin events to
 * separate destinations; both use the same verified, idempotent handler.
 */
export const POST = (request: Request) => handleStripeWebhook(request);

import { handleStripeWebhook } from "@/server/stripe/webhook";

/**
 * Stripe snapshot events, for the platform and for connected accounts. Thin (v2) events go to ../thin-webhook.
 * See src/server/stripe/webhook.ts.
 */
export const POST = (request: Request) => handleStripeWebhook(request);

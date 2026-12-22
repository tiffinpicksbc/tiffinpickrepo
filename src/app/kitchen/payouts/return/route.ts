import { payoutRedirect } from "@/server/kitchen/payouts";

/** Stripe sends the owner back here after onboarding: read the account and update the kitchen. */
export const GET = () => payoutRedirect("return");

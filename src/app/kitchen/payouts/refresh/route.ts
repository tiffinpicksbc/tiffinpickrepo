import { payoutRedirect } from "@/server/kitchen/payouts";

/** Stripe sends the owner here when an onboarding link has expired: make a fresh one. */
export const GET = () => payoutRedirect("onboard");

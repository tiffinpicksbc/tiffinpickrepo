import { payoutRedirect } from "@/server/kitchen/payouts";

/** Opens the kitchen's Stripe Express dashboard (payouts and bank details). */
export const POST = () => payoutRedirect("dashboard");

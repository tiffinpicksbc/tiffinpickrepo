import { payoutRedirect } from "@/server/kitchen/payouts";

/** POST from the portal's "Set up payouts" button: creates the Stripe account if needed, then sends the owner to Stripe. */
export const POST = () => payoutRedirect("onboard");

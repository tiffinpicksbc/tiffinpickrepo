import { syncPayoutStatus } from "@/server/kitchen/payouts";

/** POST when the owner leaves the onboarding form: refresh the kitchen's payout status from Stripe. */
export const POST = (request: Request) => syncPayoutStatus(request);

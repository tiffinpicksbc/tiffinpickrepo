import { onboardingSession } from "@/server/kitchen/payouts";

/** POST from the embedded onboarding form: returns only the Account Session's client secret. */
export const POST = (request: Request) => onboardingSession(request);

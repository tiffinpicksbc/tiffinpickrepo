import "server-only";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { stripeReady } from "@/server/stripe/client";
import {
  ensureConnectedAccount,
  expressDashboardLink,
  onboardingLink,
  syncConnectedAccount,
} from "@/server/stripe/connect";

const go = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

/**
 * Shared by the payout routes: only the signed-in owner of an approved (or submitted) kitchen gets a Stripe link.
 * Relative redirects keep the browser on the host that holds the session cookie.
 */
export async function payoutRedirect(kind: "onboard" | "return" | "dashboard") {
  const session = await kitchenOrNull();
  if (!session) return go("/kitchen/login");
  const { kitchen, user } = session;
  if (!kitchen || !["submitted", "approved"].includes(kitchen.status)) return go("/kitchen");
  if (!stripeReady()) return go("/kitchen?payouts=unavailable");
  try {
    if (kind === "return") {
      if (kitchen.stripe_account_id) await syncConnectedAccount(kitchen.stripe_account_id);
      return go("/kitchen?payouts=returned#payouts");
    }
    if (kind === "dashboard") {
      if (!kitchen.stripe_account_id) return go("/kitchen#payouts");
      return go(await expressDashboardLink(kitchen.stripe_account_id));
    }
    const accountId = await ensureConnectedAccount(kitchen, user.email);
    return go(await onboardingLink(accountId));
  } catch (error) {
    console.error("payout setup failed", error instanceof Error ? error.message : error);
    return go("/kitchen?payouts=error#payouts");
  }
}

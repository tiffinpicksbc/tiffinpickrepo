import "server-only";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { stripeReady } from "@/server/stripe/client";
import {
  createOnboardingSession,
  ensureConnectedAccount,
  syncConnectedAccount,
} from "@/server/stripe/connect";
import { stripe } from "@/server/stripe/client";
import { logError } from "@/lib/log";
import { KITCHEN_RUNS_AS } from "@/lib/stripe/account";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Same-origin requests only: these routes act on the signed-in kitchen's Stripe account. */
function fromOurSite(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}

/** The signed-in owner's kitchen, if it may set up payouts (sent for review or approved). */
async function payoutKitchen() {
  const session = await kitchenOrNull();
  if (!session?.kitchen) return null;
  if (!["submitted", "approved"].includes(session.kitchen.status)) return null;
  return session;
}

/** Account Session client secret for embedded onboarding. Creates the Stripe account on first use. */
export async function onboardingSession(request: Request) {
  if (!fromOurSite(request)) return json({ error: "Forbidden" }, 403);
  const session = await payoutKitchen();
  if (!session) return json({ error: "Sign in to your kitchen first." }, 401);
  if (!stripeReady()) return json({ error: "Payout setup is not open yet." }, 503);
  try {
    // Only used when the account is first created; afterwards Stripe's form keeps it.
    const body = (await request.json().catch(() => ({}))) as { runsAs?: unknown };
    const runsAs = KITCHEN_RUNS_AS.find((v) => v === body.runsAs) ?? "individual";
    const accountId = await ensureConnectedAccount(session.kitchen!, session.user.email, runsAs);
    return json({ clientSecret: await createOnboardingSession(accountId) });
  } catch (error) {
    logError("stripe onboarding session failed", { vendorId: session.kitchen!.id, error });
    return json({ error: "We couldn't reach Stripe. Please try again in a few minutes." }, 502);
  }
}

/** Re-reads the kitchen's Stripe status (after the owner closes the onboarding form). */
export async function syncPayoutStatus(request: Request) {
  if (!fromOurSite(request)) return json({ error: "Forbidden" }, 403);
  const session = await payoutKitchen();
  if (!session?.kitchen?.stripe_account_id) return json({ error: "No payout account yet." }, 404);
  try {
    return json(await syncConnectedAccount(session.kitchen.stripe_account_id));
  } catch (error) {
    logError("stripe payout status sync failed", { vendorId: session.kitchen.id, error });
    return json({ error: "We couldn't reach Stripe." }, 502);
  }
}

/** Opens the kitchen's Express dashboard (payout history, bank details) in a single-use link. */
export async function expressDashboard() {
  const session = await payoutKitchen();
  const go = (to: string) => new Response(null, { status: 303, headers: { Location: to } });
  if (!session?.kitchen?.stripe_account_id || !stripeReady()) return go("/kitchen#payouts");
  try {
    const link = await stripe().accounts.createLoginLink(session.kitchen.stripe_account_id);
    return go(link.url);
  } catch (error) {
    logError("stripe express dashboard link failed", { vendorId: session.kitchen.id, error });
    return go("/kitchen?payouts=error#payouts");
  }
}

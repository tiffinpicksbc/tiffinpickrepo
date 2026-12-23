// Pure helpers for Stripe Connect, as locked with Stripe (2026-12-22): Accounts v2, "recipient" configuration,
// Express dashboard, platform collects fees and covers losses, destination charges, embedded onboarding.

/** API version every Stripe call uses, pinned. Webhook endpoints must be created on the same version. */
export const STRIPE_API_VERSION = "2026-12-16.endive";

/** Only sandbox keys are allowed until the founder approves live payments. */
export const isTestModeKey = (key: string) => /^(sk|rk)_test_/.test(key);
export const isTestPublishableKey = (key: string) => /^pk_test_/.test(key);

type Requirements = {
  entries?: Array<{ awaiting_action_from?: string; minimum_deadline?: { status?: string } }> | null;
} | null;

export type KitchenAccount = {
  id: string;
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { status?: string } | null;
          payouts?: { status?: string } | null;
        } | null;
      } | null;
    } | null;
  } | null;
  requirements?: Requirements;
};

/** The kitchen can be paid once Stripe has made transfers to it active. Never rely on return URLs. */
export const canReceivePayouts = (account: KitchenAccount) =>
  account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";

/** Stripe is waiting on the kitchen for something due now (not only "eventually"). */
export const detailsDue = (account: KitchenAccount) =>
  (account.requirements?.entries ?? []).some(
    (e) =>
      e.awaiting_action_from === "user" &&
      (e.minimum_deadline?.status === "currently_due" || e.minimum_deadline?.status === "past_due"),
  );

/** How the owner runs the kitchen, asked in plain words before the bank details form opens. */
export const KITCHEN_RUNS_AS = ["individual", "company"] as const;
export type KitchenRunsAs = (typeof KITCHEN_RUNS_AS)[number];

/**
 * Request body that creates a kitchen's account, exactly as locked; prefilled with what we know. Saying up front
 * whether it is one person or a registered company spares the owner Stripe's company questions (job title,
 * "representative") when, as for most home kitchens, it is just them.
 */
export function newKitchenAccount(
  kitchen: { id: string; business_name: string },
  email?: string,
  runsAs: KitchenRunsAs = "individual",
) {
  return {
    contact_email: email,
    display_name: kitchen.business_name,
    dashboard: "express" as const,
    identity: { country: "ca", entity_type: runsAs },
    configuration: {
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    },
    defaults: {
      currency: "cad",
      locales: ["en-CA" as const],
      profile: {
        product_description: "Home-style Indian meals (tiffin), cooked and delivered by the kitchen",
      },
      responsibilities: { fees_collector: "application" as const, losses_collector: "application" as const },
    },
    include: ["configuration.recipient" as const, "requirements" as const],
    metadata: { vendor_id: kitchen.id },
  };
}

/** Thin (v2) account events that mean the kitchen's Stripe status may have changed. */
export function isAccountStatusEvent(type: string) {
  return (
    type === "v2.core.account.updated" ||
    type === "v2.core.account[requirements].updated" ||
    /^v2\.core\.account\[configuration\.[a-z_]+\]\.(capability_status_updated|updated)$/.test(type)
  );
}

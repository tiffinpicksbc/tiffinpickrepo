import "server-only";
import { site } from "@/lib/site";
import { canReceivePayouts, newKitchenAccount, type V2Account } from "@/lib/stripe/account";
import { stripeV2 } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

/**
 * The kitchen's Stripe account (Accounts v2, recipient), created on first use. The id is saved with the service
 * role because kitchens cannot write Stripe columns themselves.
 */
export async function ensureConnectedAccount(
  kitchen: { id: string; business_name: string; stripe_account_id: string | null },
  email?: string,
) {
  if (kitchen.stripe_account_id) return kitchen.stripe_account_id;
  const account = await stripeV2<V2Account>(
    "POST",
    "/v2/core/accounts",
    newKitchenAccount(kitchen, email),
    `account-${kitchen.id}`,
  );
  const { error } = await createServiceClient()
    .from("vendors")
    .update({ stripe_account_id: account.id })
    .eq("id", kitchen.id)
    .is("stripe_account_id", null);
  if (error) throw new Error(`Could not save Stripe account: ${error.message}`);
  return account.id;
}

/** A one-time Stripe-hosted link where the kitchen adds its identity and bank details. */
export async function onboardingLink(accountId: string) {
  const link = await stripeV2<{ url: string }>("POST", "/v2/core/account_links", {
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        configurations: ["recipient"],
        refresh_url: `${site.url}/kitchen/payouts/refresh`,
        return_url: `${site.url}/kitchen/payouts/return`,
      },
    },
  });
  return link.url;
}

/** A link to the kitchen's Stripe Express dashboard (payout history, bank details). */
export async function expressDashboardLink(accountId: string) {
  const link = await stripeV2<{ url: string }>("POST", "/v2/core/account_links", {
    account: accountId,
    use_case: {
      type: "account_dashboard",
      account_dashboard: { refresh_url: `${site.url}/kitchen#payouts` },
    },
  });
  return link.url;
}

/** Reads the account from Stripe and mirrors "can be paid" onto the kitchen. */
export async function syncConnectedAccount(accountId: string) {
  const account = await stripeV2<V2Account>(
    "GET",
    `/v2/core/accounts/${encodeURIComponent(accountId)}?include=configuration.recipient`,
  );
  const enabled = canReceivePayouts(account);
  const { error } = await createServiceClient()
    .from("vendors")
    .update({ payouts_enabled: enabled })
    .eq("stripe_account_id", accountId);
  if (error) throw new Error(`Could not update payouts status: ${error.message}`);
  return enabled;
}

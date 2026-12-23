import "server-only";
import {
  canReceivePayouts,
  detailsDue,
  type KitchenAccount,
  type KitchenRunsAs,
  newKitchenAccount,
} from "@/lib/stripe/account";
import { stripe } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

type Kitchen = { id: string; business_name: string; stripe_account_id: string | null };

/**
 * The kitchen's Stripe account, created on first use (Accounts v2, recipient, Express dashboard). Payouts are
 * set to manual: our payout job pays each kitchen on its own schedule and applies its protections. The id is
 * stored on the kitchen with the service role; it never comes from the browser.
 */
export async function ensureConnectedAccount(kitchen: Kitchen, email?: string, runsAs?: KitchenRunsAs) {
  if (kitchen.stripe_account_id) return kitchen.stripe_account_id;
  const s = stripe();
  const account = await s.v2.core.accounts.create(newKitchenAccount(kitchen, email, runsAs), {
    idempotencyKey: `kitchen-account-${kitchen.id}`,
  });
  await s.balanceSettings.update(
    { payments: { payouts: { schedule: { interval: "manual" } } } },
    { stripeAccount: account.id, idempotencyKey: `kitchen-manual-payouts-${account.id}` },
  );
  const { error } = await createServiceClient()
    .from("vendors")
    .update({ stripe_account_id: account.id, stripe_details_due: true })
    .eq("id", kitchen.id)
    .is("stripe_account_id", null);
  if (error) throw new Error(`Could not save Stripe account: ${error.message}`);
  return account.id;
}

/** A short-lived Account Session for the embedded onboarding form and notification banner. */
export async function createOnboardingSession(accountId: string) {
  const session = await stripe().accountSessions.create({
    account: accountId,
    components: {
      account_onboarding: { enabled: true, features: { external_account_collection: true } },
      notification_banner: { enabled: true, features: { external_account_collection: true } },
    },
  });
  return session.client_secret;
}

/** Reads the account from Stripe and mirrors "can be paid" and "details needed" onto the kitchen. */
export async function syncConnectedAccount(accountId: string) {
  const account = (await stripe().v2.core.accounts.retrieve(accountId, {
    include: ["configuration.recipient", "requirements"],
  })) as unknown as KitchenAccount;
  const status = { payouts_enabled: canReceivePayouts(account), stripe_details_due: detailsDue(account) };
  const { error } = await createServiceClient()
    .from("vendors")
    .update(status)
    .eq("stripe_account_id", accountId);
  if (error) throw new Error(`Could not update payouts status: ${error.message}`);
  return status;
}

/**
 * A payout to the kitchen's bank failed: record it for admins (the kitchen sees it in Stripe's banner). The money
 * is back in the kitchen's Stripe balance, so record_payout_failed() puts it back on the ledger for the next run.
 */
export async function recordPayoutFailure(accountId: string, payoutId: string, failureCode: string | null) {
  const db = createServiceClient();
  const { error } = await db.rpc("record_payout_failed", {
    p_stripe_payout: payoutId,
    p_failure_code: failureCode ?? "",
  });
  if (error) throw new Error(`record_payout_failed failed: ${error.code}`);
  const { data: kitchen } = await db
    .from("vendors")
    .update({ stripe_payout_failed_at: new Date().toISOString() })
    .eq("stripe_account_id", accountId)
    .select("id")
    .maybeSingle();
  await db.from("audit_log").insert({
    actor_id: null,
    action: "stripe_payout_failed",
    target_table: "vendors",
    target_id: kitchen?.id ?? null,
    metadata: { account: accountId, payout: payoutId, failure_code: failureCode },
  });
}

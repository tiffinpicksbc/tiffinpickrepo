import "server-only";
import type Stripe from "stripe";
import { isAccountStatusEvent } from "@/lib/stripe/account";
import { serverEnv } from "@/server/env";
import { cryptoProvider, stripe } from "@/server/stripe/client";
import { recordPayoutFailure, syncConnectedAccount } from "@/server/stripe/connect";
import {
  handleChargeRefunded,
  handleCheckoutExpired,
  handleCheckoutPaid,
  handleDisputeClosed,
  handleDisputeCreated,
} from "@/server/stripe/orders";
import { createServiceClient } from "@/server/supabase/service";
import { logError } from "@/lib/log";

type Verified =
  | {
      kind: "thin";
      id: string;
      type: string;
      livemode: boolean;
      relatedId: string | null;
      context: string | null;
    }
  | { kind: "snapshot"; event: Stripe.Event };

/**
 * Verifies the signature against each configured signing secret (platform, connected-account and thin
 * destinations, or the Stripe CLI's). Returns null when none matches. Thin (v2) events are recognised by
 * their payload's object type.
 */
async function verify(payload: string, header: string, secrets: string[]): Promise<Verified | null> {
  const isThin = (JSON.parse(payload) as { object?: string }).object === "v2.core.event";
  for (const secret of secrets) {
    try {
      if (isThin) {
        const n = await stripe().parseEventNotificationAsync(
          payload,
          header,
          secret,
          undefined,
          cryptoProvider,
        );
        return {
          kind: "thin",
          id: n.id,
          type: n.type,
          livemode: n.livemode,
          relatedId:
            ("related_object" in n ? (n.related_object as { id?: string } | null)?.id : null) ?? null,
          context: n.context ? String(n.context) : null,
        };
      }
      const event = await stripe().webhooks.constructEventAsync(
        payload,
        header,
        secret,
        undefined,
        cryptoProvider,
      );
      return { kind: "snapshot", event };
    } catch {
      // Try the next secret.
    }
  }
  return null;
}

/** Runs the handler for one verified event. Handlers are safe to run twice. */
async function handle(v: Verified) {
  if (v.kind === "thin") {
    if (isAccountStatusEvent(v.type) && v.relatedId) await syncConnectedAccount(v.relatedId);
    return;
  }
  const { event } = v;
  switch (event.type) {
    case "payout.failed":
      // Connected-account event: the kitchen's bank rejected a payout.
      if (event.account)
        await recordPayoutFailure(event.account, event.data.object.id, event.data.object.failure_code);
      return;
    // Orders (milestone 4). Destination charges live on the platform account, so these are platform events.
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (!event.account) await handleCheckoutPaid(event.data.object);
      return;
    case "checkout.session.expired":
      if (!event.account) await handleCheckoutExpired(event.data.object);
      return;
    case "charge.refunded":
      if (!event.account) await handleChargeRefunded(event.data.object);
      return;
    case "charge.dispute.created":
      if (!event.account) await handleDisputeCreated(event.data.object);
      return;
    case "charge.dispute.closed":
      if (!event.account) await handleDisputeClosed(event.data.object);
      return;
    default:
      return;
  }
}

export async function handleStripeWebhook(request: Request) {
  const secrets = serverEnv.stripeWebhookSecrets();
  if (secrets.length === 0) return new Response("Webhooks are not configured", { status: 503 }); // fail closed
  const header = request.headers.get("stripe-signature");
  if (!header) return new Response("Missing signature", { status: 400 });
  const payload = await request.text();

  let verified: Verified | null;
  try {
    verified = await verify(payload, header, secrets);
  } catch {
    verified = null; // not JSON
  }
  if (!verified) return new Response("Bad signature", { status: 400 });

  const id = verified.kind === "thin" ? verified.id : verified.event.id;
  const type = verified.kind === "thin" ? verified.type : verified.event.type;
  const livemode = verified.kind === "thin" ? verified.livemode : verified.event.livemode;
  const account =
    verified.kind === "thin" ? (verified.relatedId ?? verified.context) : (verified.event.account ?? null);
  if (livemode) return new Response("Live events are not accepted", { status: 400 });

  const db = createServiceClient();
  await db
    .from("stripe_events")
    .upsert({ id, type, account, livemode }, { onConflict: "id", ignoreDuplicates: true });
  const { data: seen } = await db.from("stripe_events").select("processed_at").eq("id", id).maybeSingle();
  if (seen?.processed_at) return Response.json({ received: true, duplicate: true });

  try {
    await handle(verified);
  } catch (error) {
    // A 500 makes Stripe retry with backoff; the event stays unprocessed until then.
    logError("stripe webhook handler failed", { type, eventId: id, error });
    return new Response("Handler failed", { status: 500 });
  }
  await db.from("stripe_events").update({ processed_at: new Date().toISOString() }).eq("id", id);
  return Response.json({ received: true });
}

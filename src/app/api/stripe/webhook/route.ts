import { accountIdFromEvent } from "@/lib/stripe/account";
import { verifyStripeSignature } from "@/lib/stripe/signature";
import { serverEnv } from "@/server/env";
import { syncConnectedAccount } from "@/server/stripe/connect";
import { createServiceClient } from "@/server/supabase/service";

type StripeEvent = {
  id: string;
  type: string;
  livemode: boolean;
  account?: string;
  context?: string | null;
  related_object?: { id?: string; type?: string } | null;
  data?: { object?: { id?: string; object?: string } };
};

/**
 * Stripe webhooks: classic snapshot events and v2 thin events (Accounts v2 sends v2.core.account[...] events). Each event is verified, stored once
 * in stripe_events and then handled; a retried delivery of a handled event is acknowledged without acting twice.
 */
export async function POST(request: Request) {
  const secret = serverEnv.stripeWebhookSecret();
  if (!secret) return new Response("Webhooks are not configured", { status: 503 });
  const payload = await request.text();
  if (!(await verifyStripeSignature(payload, request.headers.get("stripe-signature"), secret))) {
    return new Response("Bad signature", { status: 400 });
  }
  const event = JSON.parse(payload) as StripeEvent;
  if (event.livemode) return new Response("Live events are not accepted", { status: 400 });

  const db = createServiceClient();
  const { data: seen } = await db
    .from("stripe_events")
    .select("processed_at")
    .eq("id", event.id)
    .maybeSingle();
  if (seen?.processed_at) return Response.json({ received: true, duplicate: true });
  if (!seen) {
    await db.from("stripe_events").insert({
      id: event.id,
      type: event.type,
      account: accountIdFromEvent(event) ?? event.account ?? event.context ?? null,
      livemode: event.livemode,
    });
  }

  try {
    const accountId = accountIdFromEvent(event);
    if (accountId) await syncConnectedAccount(accountId);
  } catch (error) {
    // A 500 makes Stripe retry later; the event stays unprocessed until then.
    console.error("stripe webhook failed", event.type, error instanceof Error ? error.message : error);
    return new Response("Handler failed", { status: 500 });
  }

  await db.from("stripe_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id);
  return Response.json({ received: true });
}

import "server-only";
import { stripe } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

/**
 * Money between Tiffin Picks and a kitchen outside a customer refund, made on Stripe first and then recorded
 * (`record_kitchen_money()`), so the kitchen's ledger always matches its Stripe balance:
 * - takeBack: reverses the kitchen's transfers (that order's, or its most recent ones) up to the amount;
 * - credit: a transfer to the kitchen's Stripe account.
 * `key` makes a retry safe: Stripe returns the same objects for the same key.
 */
type Move = {
  vendorId: string;
  orderId?: string | null;
  amount: number;
  note: string;
  key: string;
  /** Who did it, for the audit log; null when Stripe did (a lost chargeback). */
  actorId: string | null;
};

async function record(m: Move, kind: "transfer_reversal" | "adjustment", amount: number, object: string) {
  const { error } = await createServiceClient().rpc("record_kitchen_money", {
    p_vendor: m.vendorId,
    p_order: (m.orderId ?? null) as string,
    p_kind: kind,
    p_amount_cents: amount,
    p_stripe_object: object,
    p_note: m.note,
    p_actor: m.actorId as string,
  });
  if (error) throw new Error(`record_kitchen_money failed: ${error.code}`);
}

/** Returns how much was taken back (less than asked only if the kitchen's transfers can't cover it). */
export async function takeBack(m: Move): Promise<number> {
  const db = createServiceClient();
  let charges = db
    .from("ledger_entries")
    .select("stripe_object_id, order_id")
    .eq("vendor_id", m.vendorId)
    .eq("kind", "charge")
    .not("stripe_object_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(20);
  if (m.orderId) charges = charges.eq("order_id", m.orderId);
  const { data, error } = await charges;
  if (error) throw new Error(`charges lookup failed: ${error.code}`);

  let left = m.amount;
  for (const row of data ?? []) {
    if (left <= 0) break;
    const charge = await stripe().charges.retrieve(row.stripe_object_id!, { expand: ["transfer"] });
    const transfer = charge.transfer;
    if (!transfer || typeof transfer === "string") continue;
    const reversible = transfer.amount - transfer.amount_reversed;
    const amount = Math.min(left, reversible);
    if (amount <= 0) continue;
    const reversal = await stripe().transfers.createReversal(
      transfer.id,
      { amount, metadata: { reason: m.note.slice(0, 200), vendor_id: m.vendorId } },
      { idempotencyKey: `${m.key}-${transfer.id}` },
    );
    await record({ ...m, orderId: m.orderId ?? row.order_id }, "transfer_reversal", -amount, reversal.id);
    left -= amount;
  }
  return m.amount - left;
}

export async function credit(m: Move): Promise<void> {
  const { data: vendor } = await createServiceClient()
    .from("vendors")
    .select("stripe_account_id")
    .eq("id", m.vendorId)
    .single();
  if (!vendor?.stripe_account_id) throw new Error("kitchen has no Stripe account");
  const transfer = await stripe().transfers.create(
    {
      amount: m.amount,
      currency: "cad",
      destination: vendor.stripe_account_id,
      metadata: { reason: m.note.slice(0, 200), vendor_id: m.vendorId },
    },
    { idempotencyKey: m.key },
  );
  await record(m, "adjustment", m.amount, transfer.id);
}

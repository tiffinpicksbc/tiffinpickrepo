"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { formDataToObject } from "@/lib/validation/waitlist";
import { adjustmentSchema, reportIssueSchema, resolveIssueSchema } from "@/lib/validation/issues";
import { detectDocumentType } from "@/lib/validation/kitchen";
import { formatCents } from "@/lib/validation/menu";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { sendEmail } from "@/server/email";
import { stripe, stripeReady } from "@/server/stripe/client";
import { credit, takeBack } from "@/server/stripe/kitchen-money";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const i of issues) errors[String(i.path[0])] ??= i.message;
  return errors;
}

/** Customer: report a problem with one meal, with an optional photo (checked by its bytes, stored privately). */
export async function reportIssue(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = {
    deliveryId: String(form.get("deliveryId") ?? ""),
    kind: String(form.get("kind") ?? ""),
    description: String(form.get("description") ?? ""),
  };
  const orderId = String(form.get("orderId") ?? "");
  const parsed = reportIssueSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw };

  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "Please sign in again.", values: raw };

  let photoPath: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_PHOTO_BYTES) {
      return {
        status: "error",
        errors: { photo: "That photo is over 10 MB. Try a smaller one." },
        values: raw,
      };
    }
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const type = detectDocumentType(bytes);
    if (!type || !PHOTO_TYPES.has(type.mime)) {
      return {
        status: "error",
        errors: { photo: "Please add a photo (JPEG, PNG, WebP or HEIC)." },
        values: raw,
      };
    }
    photoPath = `${user.id}/${crypto.randomUUID()}.${type.ext}`;
    const upload = await supabase.storage
      .from("issue-photos")
      .upload(photoPath, bytes, { contentType: type.mime, upsert: false });
    if (upload.error) {
      logError("issue photo upload failed", { message: upload.error.message });
      return { status: "error", message: "We could not upload the photo. Please try again.", values: raw };
    }
  }

  const { error } = await supabase.rpc("report_issue", {
    p_delivery: parsed.data.deliveryId,
    p_kind: parsed.data.kind as "other",
    p_description: parsed.data.description,
    p_photo_path: photoPath as string,
  });
  if (error) {
    if (photoPath) await supabase.storage.from("issue-photos").remove([photoPath]);
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    if (error.code !== "P0002") logError("report_issue failed", { code: error.code });
    return { status: "error", message: "We could not send your report. Please try again.", values: raw };
  }
  revalidatePath(`/account/orders/${orderId}`);
  redirect(`/account/orders/${orderId}?done=reported`);
}

/**
 * Refunds an issue on Stripe and, when the kitchen is responsible, takes the same amount back from the kitchen.
 * The refund never reverses the transfer itself (Stripe would only reverse it in proportion and keep our share
 * on us); instead an explicit transfer reversal takes the full amount from the kitchen, so it comes off the
 * kitchen's next payout (founder rule). When Tiffin Picks is responsible, only the refund is made. Each step has
 * its own idempotency key, so a retry never refunds or takes back twice.
 */
async function refundIssue(issue: {
  id: string;
  paymentIntent: string;
  amount: number;
  kitchenAtFault: boolean;
  vendorId: string;
  orderId: string;
  orderCode: string;
  actorId: string;
}) {
  const refund = await stripe().refunds.create(
    {
      payment_intent: issue.paymentIntent,
      amount: issue.amount,
      reverse_transfer: false,
      refund_application_fee: false,
      // The webhook leaves the kitchen's ledger alone for these: the kitchen's share moves by the reversal below.
      metadata: { issue_id: issue.id, borne_by: "platform" },
    },
    { idempotencyKey: `issue-${issue.id}` },
  );
  if (issue.kitchenAtFault) {
    await takeBack({
      vendorId: issue.vendorId,
      orderId: issue.orderId,
      amount: issue.amount,
      note: `Refund for a problem on order ${issue.orderCode}`,
      key: `issue-reversal-${issue.id}`,
      actorId: issue.actorId,
    });
  }
  await createServiceClient().rpc("record_issue_refund", { p_issue: issue.id, p_refund: refund.id });
}

/** Admin: decide an issue, then refund on Stripe (see refundIssue). */
export async function resolveIssue(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = resolveIssueSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Please sign in again." };
  const { issueId, refund, fault, note } = parsed.data;

  const { data, error } = await admin.supabase.rpc("resolve_issue", {
    p_issue: issueId,
    p_refund_cents: refund,
    p_kitchen_at_fault: fault === "kitchen",
    p_note: note,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    logError("resolve_issue failed", { code: error.code, issueId });
    return { status: "error", message: "Something went wrong. Please try again.", values: raw };
  }
  revalidatePath("/admin/issues");
  revalidatePath(`/admin/issues/${issueId}`);
  const decided = data?.[0];
  if (!decided || decided.refund_cents === 0 || !decided.payment_intent) {
    await emailCustomer(issueId, 0);
    return { status: "success", message: "Decided." };
  }
  const refunded = await tryRefund(issueId, admin.user.id);
  return refunded
    ? { status: "success", message: "Decided and refunded." }
    : { status: "error", message: "Decided, but the refund has not gone through. Use Retry refund." };
}

/** Refunds a decided issue that has no Stripe refund yet. Returns whether it went through. */
async function tryRefund(issueId: string, actorId: string): Promise<boolean> {
  if (!stripeReady()) return false;
  const { data: issue } = await createServiceClient()
    .from("issues")
    .select(
      "refund_cents, kitchen_at_fault, stripe_refund_id, status, vendor_id, order_id, orders(code, stripe_payment_intent_id)",
    )
    .eq("id", issueId)
    .maybeSingle();
  const pi = issue?.orders?.stripe_payment_intent_id;
  if (!issue || issue.status !== "resolved" || issue.stripe_refund_id || !pi || !issue.refund_cents)
    return false;
  try {
    await refundIssue({
      id: issueId,
      paymentIntent: pi,
      amount: issue.refund_cents,
      kitchenAtFault: !!issue.kitchen_at_fault,
      vendorId: issue.vendor_id,
      orderId: issue.order_id,
      orderCode: issue.orders?.code ?? "",
      actorId,
    });
  } catch (e) {
    logError("issue refund failed", { issueId, error: e });
    return false;
  }
  await emailCustomer(issueId, issue.refund_cents);
  return true;
}

/** Admin: retry the Stripe refund of a decided issue (same idempotency keys, so never twice). */
export async function retryIssueRefund(form: FormData): Promise<void> {
  const issueId = String(form.get("issueId") ?? "");
  const admin = await adminOrNull();
  if (!admin || !/^[0-9a-f-]{36}$/i.test(issueId)) return;
  await tryRefund(issueId, admin.user.id);
  revalidatePath(`/admin/issues/${issueId}`);
}

async function emailCustomer(issueId: string, refundCents: number) {
  const db = createServiceClient();
  const { data: issue } = await db
    .from("issues")
    .select("order_id, customer_id, status, resolution_note, orders(code)")
    .eq("id", issueId)
    .single();
  if (!issue) return;
  const { data: user } = await db.auth.admin.getUserById(issue.customer_id);
  const to = user?.user?.email;
  if (!to) return;
  await sendEmail({
    to,
    subject: `About the problem you reported on order ${issue.orders?.code ?? ""}`.trim(),
    idempotencyKey: `issue-decided/${issueId}`,
    text: [
      refundCents > 0
        ? `We're refunding ${formatCents(refundCents)}. It usually reaches your card in 5 to 10 business days.`
        : "We've looked into the problem you reported.",
      issue.resolution_note ? `Note: ${issue.resolution_note}` : null,
      `Your order: ${site.url}/account/orders/${issue.order_id}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
}

/**
 * Admin: take money back from a kitchen (e.g. a chargeback or dispute fee it caused) or credit it, with the
 * reason. Made on Stripe at once (transfer reversal or transfer), so it is reflected in the kitchen's next payout.
 * The form carries a one-time key, so a double submit does not move money twice.
 */
export async function addAdjustment(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = adjustmentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Please sign in again." };
  if (!stripeReady()) {
    return {
      status: "error",
      message: "Stripe is not set up on this site, so no money can move.",
      values: raw,
    };
  }
  const { vendorId, direction, amount, note, key } = parsed.data;
  const orderId = raw.orderId && /^[0-9a-f-]{36}$/i.test(raw.orderId) ? raw.orderId : null;
  const move = { vendorId, orderId, amount, note, key: `adjust-${key}`, actorId: admin.user.id };
  try {
    if (direction === "credit") {
      await credit(move);
    } else {
      const taken = await takeBack(move);
      if (taken < amount) {
        revalidatePath(`/admin/kitchens/${vendorId}`);
        return {
          status: "error",
          message: `Only ${formatCents(taken)} could be taken back: the kitchen's recent payments don't cover the rest.`,
        };
      }
    }
  } catch (e) {
    logError("adjustment failed", { vendorId, error: e });
    return { status: "error", message: "Stripe refused it. Please try again.", values: raw };
  }
  revalidatePath(`/admin/kitchens/${vendorId}`);
  return {
    status: "success",
    message: `${direction === "deduct" ? "Taken back" : "Credited"}: ${formatCents(amount)}.`,
  };
}

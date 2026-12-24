"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { formDataToObject } from "@/lib/validation/waitlist";
import {
  adjustmentSchema,
  answerIssueSchema,
  issueKindLabel,
  reportIssueSchema,
} from "@/lib/validation/issues";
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
  await emailKitchenNewProblem(parsed.data.deliveryId);
  revalidatePath(`/account/orders/${orderId}`);
  redirect(`/account/orders/${orderId}?done=reported`);
}

/**
 * The kitchen's refund for a problem, on Stripe. Like any refund of a destination charge it takes the kitchen's
 * share back in proportion (`reverse_transfer`) and returns the same share of our commission
 * (`refund_application_fee`), so our fee goes out with the refund (founder, 2026-12-22) and the rest comes off the
 * kitchen's next payout. The webhook records both in the ledger. One idempotency key per problem, so a retry never
 * refunds twice.
 */
async function refundIssue(issueId: string): Promise<boolean> {
  if (!stripeReady()) return false;
  const db = createServiceClient();
  const { data: issue } = await db
    .from("issues")
    .select("refund_cents, stripe_refund_id, status, orders(stripe_payment_intent_id)")
    .eq("id", issueId)
    .maybeSingle();
  const pi = issue?.orders?.stripe_payment_intent_id;
  if (!issue || issue.status !== "resolved" || issue.stripe_refund_id || !pi || !issue.refund_cents)
    return false;
  try {
    const refund = await stripe().refunds.create(
      {
        payment_intent: pi,
        amount: issue.refund_cents,
        reverse_transfer: true,
        refund_application_fee: true,
        metadata: { issue_id: issueId },
      },
      { idempotencyKey: `issue-${issueId}` },
    );
    await db.rpc("record_issue_refund", { p_issue: issueId, p_refund: refund.id });
  } catch (e) {
    logError("issue refund failed", { issueId, error: e });
    return false;
  }
  return true;
}

/** Kitchen: answer a problem on one of its meals, with a refund (up to that meal's price) or a note. */
export async function answerIssue(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = answerIssueSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw };
  const { issueId, refund, note } = parsed.data;
  if (refund > 0 && !stripeReady()) {
    return {
      status: "error",
      message: "Refunds aren't switched on yet. Answer with a note for now.",
      values: raw,
    };
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("answer_issue", {
    p_issue: issueId,
    p_refund_cents: refund,
    p_note: note,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    if (error.code !== "P0002") logError("answer_issue failed", { code: error.code, issueId });
    return { status: "error", message: "Something went wrong. Please try again.", values: raw };
  }
  revalidatePath("/kitchen/problems");
  revalidatePath("/kitchen/earnings");
  const answered = data?.[0];
  if (!answered || answered.refund_cents === 0 || !answered.payment_intent) {
    await emailCustomerAnswer(issueId);
    return { status: "success", message: "Answered. The customer has been emailed." };
  }
  if (!(await refundIssue(issueId))) {
    return {
      status: "error",
      message: "Answered, but the refund hasn't gone through yet. Use Retry refund.",
    };
  }
  await emailCustomerAnswer(issueId);
  return {
    status: "success",
    message: `Refunded ${formatCents(answered.refund_cents)}. The customer has been emailed.`,
  };
}

/** Kitchen: retry the Stripe refund of an answered problem (same idempotency key, so never twice). */
export async function retryIssueRefund(form: FormData): Promise<void> {
  const issueId = String(form.get("issueId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(issueId)) return;
  // The owner's own session must see the problem (RLS), so no one else can trigger a refund.
  const { data: mine } = await (
    await createSessionClient()
  )
    .from("issues")
    .select("id, vendor_id")
    .eq("id", issueId)
    .maybeSingle();
  if (!mine) return;
  const { data: owns } = await (await createSessionClient()).rpc("owns_vendor", { p_vendor: mine.vendor_id });
  if (!owns) return;
  if (await refundIssue(issueId)) await emailCustomerAnswer(issueId);
  revalidatePath("/kitchen/problems");
}

async function emailCustomerAnswer(issueId: string) {
  const db = createServiceClient();
  const { data: issue } = await db
    .from("issues")
    .select("order_id, customer_id, refund_cents, resolution_note, orders(code), vendors(business_name)")
    .eq("id", issueId)
    .single();
  // No customer when they deleted their account: nobody to email.
  if (!issue?.customer_id) return;
  const { data: user } = await db.auth.admin.getUserById(issue.customer_id);
  const to = user?.user?.email;
  if (!to) return;
  const kitchen = issue.vendors?.business_name ?? "The kitchen";
  await sendEmail({
    to,
    subject: `${kitchen} answered the problem on order ${issue.orders?.code ?? ""}`.trim(),
    idempotencyKey: `issue-answered/${issueId}`,
    text: [
      issue.refund_cents
        ? `${kitchen} is refunding ${formatCents(issue.refund_cents)}. It usually reaches your card in 5 to 10 business days.`
        : `${kitchen} has answered the problem you reported, without a refund.`,
      issue.resolution_note ? `Their note: ${issue.resolution_note}` : null,
      `You can talk to the kitchen directly, cancel the rest of your plan (meals not yet on their way are refunded), or try another kitchen. Your order: ${site.url}/account/orders/${issue.order_id}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
}

/** Tells the kitchen's owner about a new problem report; it must answer before its next payout. */
async function emailKitchenNewProblem(deliveryId: string) {
  const db = createServiceClient();
  const { data: issue } = await db
    .from("issues")
    .select("id, kind, orders(code), vendors(owner_id)")
    .eq("delivery_id", deliveryId)
    .maybeSingle();
  const ownerId = issue?.vendors?.owner_id;
  if (!issue || !ownerId) return;
  const { data: owner } = await db.auth.admin.getUserById(ownerId);
  const to = owner?.user?.email;
  if (!to) return;
  await sendEmail({
    to,
    subject: `A customer reported a problem on order ${issue.orders?.code ?? ""}`.trim(),
    idempotencyKey: `issue-reported/${issue.id}`,
    text: [
      `A customer reported a problem with a meal on order ${issue.orders?.code ?? ""}: ${issueKindLabel(issue.kind).toLowerCase()}.`,
      "Please answer it: refund the meal, part of it, or explain why not. Your next payout waits until you answer.",
      `${site.url}/kitchen/problems`,
    ].join("\n\n"),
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

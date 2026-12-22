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
 * Admin: decide an issue, then refund on Stripe. Kitchen responsible: the refund comes back from the kitchen's
 * transfer and our commission is kept, so it comes off the kitchen's next payout. Tiffin Picks responsible
 * (goodwill, or customer fraud when the kitchen delivered properly): the platform pays it.
 */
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
  const decided = data?.[0];
  let refunded = false;
  if (decided && decided.refund_cents > 0 && decided.payment_intent) {
    if (!stripeReady()) {
      revalidatePath(`/admin/issues/${issueId}`);
      return {
        status: "error",
        message:
          "Decided, but Stripe is not set up on this site, so no refund was made. Refund it in Stripe.",
      };
    }
    try {
      const r = await stripe().refunds.create(
        {
          payment_intent: decided.payment_intent,
          amount: decided.refund_cents,
          reverse_transfer: decided.kitchen_at_fault,
          refund_application_fee: false,
          metadata: { issue_id: issueId, borne_by: decided.kitchen_at_fault ? "kitchen" : "platform" },
        },
        { idempotencyKey: `issue-${issueId}` },
      );
      await createServiceClient().rpc("record_issue_refund", { p_issue: issueId, p_refund: r.id });
      refunded = true;
    } catch (e) {
      logError("issue refund failed", { issueId, error: e });
      revalidatePath(`/admin/issues/${issueId}`);
      return { status: "error", message: "Decided, but the Stripe refund failed. Use Retry refund." };
    }
  }
  await emailCustomer(issueId, refunded ? decided!.refund_cents : 0);
  revalidatePath("/admin/issues");
  revalidatePath(`/admin/issues/${issueId}`);
  return { status: "success", message: refunded ? "Decided and refunded." : "Decided." };
}

/** Admin: retry the Stripe refund of a decided issue (same idempotency key, so never twice). */
export async function retryIssueRefund(form: FormData): Promise<void> {
  const issueId = String(form.get("issueId") ?? "");
  const admin = await adminOrNull();
  if (!admin || !stripeReady()) return;
  const { data: issue } = await admin.supabase
    .from("issues")
    .select("refund_cents, kitchen_at_fault, stripe_refund_id, status, orders(stripe_payment_intent_id)")
    .eq("id", issueId)
    .maybeSingle();
  const pi = issue?.orders?.stripe_payment_intent_id;
  if (!issue || issue.status !== "resolved" || issue.stripe_refund_id || !pi || !issue.refund_cents) return;
  try {
    const r = await stripe().refunds.create(
      {
        payment_intent: pi,
        amount: issue.refund_cents,
        reverse_transfer: !!issue.kitchen_at_fault,
        refund_application_fee: false,
        metadata: { issue_id: issueId, borne_by: issue.kitchen_at_fault ? "kitchen" : "platform" },
      },
      { idempotencyKey: `issue-${issueId}` },
    );
    await createServiceClient().rpc("record_issue_refund", { p_issue: issueId, p_refund: r.id });
    await emailCustomer(issueId, issue.refund_cents);
  } catch (e) {
    logError("issue refund retry failed", { issueId, error: e });
  }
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

/** Admin: a deduction from, or credit to, a kitchen's next payout, with the reason. */
export async function addAdjustment(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = adjustmentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Please sign in again." };
  const { vendorId, direction, amount, note } = parsed.data;
  const orderId = raw.orderId && /^[0-9a-f-]{36}$/i.test(raw.orderId) ? raw.orderId : null;
  const { error } = await admin.supabase.rpc("record_adjustment", {
    p_vendor: vendorId,
    p_amount_cents: direction === "deduct" ? -amount : amount,
    p_note: note,
    p_order: orderId as string,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    logError("record_adjustment failed", { code: error.code, vendorId });
    return { status: "error", message: "Something went wrong. Please try again.", values: raw };
  }
  revalidatePath(`/admin/kitchens/${vendorId}`);
  return { status: "success", message: `${direction === "deduct" ? "Deduction" : "Credit"} recorded.` };
}

"use server";

import { revalidatePath } from "next/cache";
import { documentReviewSchema, kitchenDecisionSchema } from "@/lib/validation/kitchen";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import { createServiceClient } from "@/server/supabase/service";

const NOT_ADMIN: FormState = { status: "error", message: "Your session has ended. Please sign in again." };

export async function reviewDocument(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = documentReviewSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const { supabase, user } = admin;
  const d = parsed.data;

  const { data: doc } = await supabase
    .from("vendor_documents")
    .select("vendor_id, kind")
    .eq("id", d.documentId)
    .single();
  if (!doc) return { status: "error", message: "That document no longer exists." };
  if (d.decision === "accepted" && doc.kind === "health_permit" && !d.expiresOn) {
    return {
      status: "error",
      errors: { expiresOn: "Enter the expiry date shown on the permit." },
      values: raw,
    };
  }
  const { error } = await supabase
    .from("vendor_documents")
    .update({
      status: d.decision,
      review_note: d.note || null,
      expires_on: d.expiresOn,
      reviewed_at: new Date().toISOString(),
      reviewed_by: user.id,
    })
    .eq("id", d.documentId);
  if (error) return { status: "error", message: "Could not save. Please try again." };
  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "review_document",
    target_table: "vendor_documents",
    target_id: d.documentId,
    metadata: { decision: d.decision, kind: doc.kind, expires_on: d.expiresOn, note: d.note || null },
  });
  revalidatePath(`/admin/kitchens/${doc.vendor_id}`);
  return { status: "success", message: d.decision === "accepted" ? "Accepted." : "Sent back." };
}

export async function decideKitchen(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = kitchenDecisionSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const d = parsed.data;
  // review_kitchen() checks the documents, records the permit check and writes the audit entry.
  const { error } = await admin.supabase.rpc("review_kitchen", {
    p_vendor: d.vendorId,
    p_decision: d.decision,
    p_note: d.note,
  });
  if (error) {
    return {
      status: "error",
      message: error.code === "P0001" ? `${error.message}.` : "Could not save. Please try again.",
      values: raw,
    };
  }
  revalidatePath("/admin/kitchens");
  revalidatePath(`/admin/kitchens/${d.vendorId}`);
  return { status: "success", message: "Decision saved." };
}

/** Admin: undo a kitchen's leaving. It is listed again; meals already refunded stay cancelled. */
export async function cancelKitchenLeaving(form: FormData) {
  const vendorId = String(form.get("vendorId") ?? "");
  const admin = await adminOrNull();
  if (!admin || !/^[0-9a-f-]{36}$/.test(vendorId)) return;
  const { error } = await admin.supabase.rpc("admin_cancel_kitchen_leaving", { p_vendor: vendorId });
  if (error) {
    logError("admin_cancel_kitchen_leaving failed", { vendorId, code: error.code });
    return;
  }
  const db = createServiceClient();
  const { data: kitchen } = await db
    .from("vendors")
    .select("owner_id, business_name")
    .eq("id", vendorId)
    .single();
  const { data: owner } = kitchen ? await db.auth.admin.getUserById(kitchen.owner_id) : { data: null };
  if (kitchen && owner?.user?.email) {
    await sendEmail({
      to: owner.user.email,
      subject: `${kitchen.business_name} is staying on Tiffin Picks`,
      idempotencyKey: `kitchen-stays/${vendorId}/${Date.now()}`,
      text: [
        `As you asked, ${kitchen.business_name} is no longer leaving Tiffin Picks. Customers can find and order from you again.`,
        "Meals that were cancelled and refunded when you chose to leave stay cancelled. If you want catering requests, switch them back on in Catering.",
        `Your kitchen: ${site.url}/kitchen`,
      ].join("\n\n"),
    });
  }
  revalidatePath(`/admin/kitchens/${vendorId}`);
}

/** Admin: mark a kitchen as a test kitchen (hidden from browse), or back to a real one. */
export async function setKitchenTest(form: FormData) {
  const vendorId = String(form.get("vendorId") ?? "");
  const test = form.get("test") === "true";
  const admin = await adminOrNull();
  if (!admin || !/^[0-9a-f-]{36}$/.test(vendorId)) return;
  const { error } = await admin.supabase.rpc("set_kitchen_test", { p_vendor: vendorId, p_test: test });
  if (error) logError("set_kitchen_test failed", { vendorId, code: error.code });
  revalidatePath(`/admin/kitchens/${vendorId}`);
  revalidatePath("/admin/testing");
}

"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import { hideReviewSchema, reviewSchema } from "@/lib/validation/reviews";
import { formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { createSessionClient } from "@/server/supabase/session";

/** Customer: rate an order (taste, portion, on time) once a meal was delivered. Saving again updates it. */
export async function reviewOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { status: "error", errors, values: raw };
  }
  const supabase = await createSessionClient();
  const { orderId, taste, portion, onTime, comment } = parsed.data;
  const { error } = await supabase.rpc("review_my_order", {
    p_order: orderId,
    p_taste: taste,
    p_portion: portion,
    p_on_time: onTime,
    p_comment: comment,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    if (error.code !== "P0002") logError("review_my_order failed", { code: error.code });
    return { status: "error", message: "We could not save your review. Please try again.", values: raw };
  }
  revalidatePath(`/account/orders/${orderId}`);
  return { status: "success", message: "Thanks! Your review is saved.", values: raw };
}

/** Admin: hide a review that breaks the rules (with a reason), or show it again. Audited in the database. */
export async function setReviewHidden(form: FormData): Promise<void> {
  const parsed = hideReviewSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { reviewId, vendorId, hidden, reason } = parsed.data;
  const { error } = await admin.supabase.rpc("set_review_hidden", {
    p_review: reviewId,
    p_hidden: hidden,
    p_reason: reason,
  });
  if (error) logError("set_review_hidden failed", { code: error.code, reviewId });
  revalidatePath(`/admin/kitchens/${vendorId}`);
}

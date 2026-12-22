"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import type { FormState } from "@/server/actions/form-state";
import { createSessionClient } from "@/server/supabase/session";

const UUID = /^[0-9a-f-]{36}$/i;

/** Customer: join a full kitchen's waitlist for a plan. */
export async function joinKitchenWaitlist(_prev: FormState, form: FormData): Promise<FormState> {
  const planId = String(form.get("planId") ?? "");
  const path = String(form.get("path") ?? "");
  if (!UUID.test(planId)) return { status: "error", message: "This plan is no longer available." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("join_kitchen_waitlist", { p_plan: planId });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message };
    if (error.code === "42501") return { status: "error", message: "Please sign in again." };
    logError("join_kitchen_waitlist failed", { code: error.code, planId });
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  if (path.startsWith("/kitchens/")) revalidatePath(path);
  return {
    status: "success",
    message:
      "You're on the waitlist. We'll email you once when a spot opens; then it's first come, first served.",
  };
}

/** Customer: leave a kitchen's waitlist. */
export async function leaveKitchenWaitlist(form: FormData) {
  const vendorId = String(form.get("vendorId") ?? "");
  const path = String(form.get("path") ?? "");
  if (!UUID.test(vendorId)) return;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("leave_kitchen_waitlist", { p_vendor: vendorId });
  if (error) logError("leave_kitchen_waitlist failed", { code: error.code, vendorId });
  if (path.startsWith("/kitchens/")) revalidatePath(path);
}

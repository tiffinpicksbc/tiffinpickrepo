"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { leaveSchema } from "@/lib/validation/leaving";
import { formDataToObject } from "@/lib/validation/waitlist";
import { logError } from "@/lib/log";
import type { FormState } from "@/server/actions/form-state";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { emailLeavingCustomers, refundLeavingOrders } from "@/server/kitchen/leaving";
import { stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

/** Owner: leave Tiffin Picks on a last delivery day. Later meals are refunded and customers emailed. */
export async function leaveTiffinPicks(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as FormState["values"];
  const parsed = leaveSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { status: "error", errors, values: raw };
  }
  const own = await kitchenOrNull();
  if (!own?.kitchen) return { status: "error", message: "Sign in to your kitchen first." };

  if (!stripeReady()) {
    const { count } = await createServiceClient()
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", own.kitchen.id)
      .in("status", ["awaiting_kitchen", "active", "paused"])
      .not("stripe_payment_intent_id", "is", null);
    if (count) {
      return {
        status: "error",
        message: "Refunds are not available right now, so you can't leave yet. Please try again later.",
        values: raw,
      };
    }
  }

  const { data, error } = await own.supabase.rpc("leave_tiffin_picks", {
    p_last_day: parsed.data.lastDay,
    p_reason: parsed.data.reason,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message, values: raw };
    logError("leave_tiffin_picks failed", { code: error.code });
    return { status: "error", message: "Something went wrong. Please try again.", values: raw };
  }
  await refundLeavingOrders(own.kitchen.id);
  await emailLeavingCustomers((data ?? []).map((o) => o.order_id));
  revalidatePath("/kitchen");
  redirect("/kitchen/leave?done=1");
}

/** Owner: retry leaving refunds that didn't go through. */
export async function retryLeavingRefunds() {
  const own = await kitchenOrNull();
  if (!own?.kitchen?.leaving_on) return;
  await refundLeavingOrders(own.kitchen.id);
  revalidatePath("/kitchen/leave");
}

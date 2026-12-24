"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { gstSettingsSchema } from "@/lib/marketplace/gst";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { logError } from "@/lib/log";

export type GstFormState = {
  status: "idle" | "saved" | "error";
  message?: string;
  // What was sent, so the form shows it again after it resets.
  gstNumber?: string;
  chargesGst?: boolean;
};

/** Kitchen: its GST number and whether its new orders charge GST (founder, 2026-12-24: each kitchen decides). */
export async function saveGstSettings(_prev: GstFormState, form: FormData): Promise<GstFormState> {
  const raw = String(form.get("gstNumber") ?? "");
  const sent = { gstNumber: raw, chargesGst: form.get("chargesGst") === "on" };
  const parsed = gstSettingsSchema.safeParse(sent);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message, ...sent };
  const { supabase, kitchen } = await requireMyKitchen();
  const { chargesGst, gstNumber } = parsed.data;
  const { error } = await supabase
    .from("vendors")
    .update({ charges_gst: chargesGst, gst_number: gstNumber || null })
    .eq("id", kitchen.id);
  if (error) {
    logError("kitchen.gst_save_failed", { code: error.code });
    return { status: "error", message: "We could not save that. Please try again.", ...sent };
  }
  revalidatePath("/kitchen");
  revalidatePath("/kitchen/gst");
  if (kitchen.slug) revalidatePath(`/kitchens/${kitchen.slug}`);
  return {
    status: "saved",
    message: chargesGst
      ? "Saved. New orders add GST and show your GST number on the receipt."
      : "Saved. New orders don't charge GST.",
    gstNumber,
    chargesGst,
  };
}

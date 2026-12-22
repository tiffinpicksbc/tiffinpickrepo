"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import { deliveryIdSchema, dispatchSchema, failSchema } from "@/lib/marketplace/kitchen-orders";
import { detectDocumentType, MAX_DOCUMENT_BYTES } from "@/lib/validation/kitchen";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { emailOutForDelivery } from "@/server/kitchen/customer-emails";

// Dispatch: out for delivery, delivered (with an optional drop-off photo) and failed. Each runs as the signed-in
// owner through dispatch_delivery(), mark_delivered() and mark_delivery_failed(), which check ownership, the
// order's state and the day. No live tracking: just who is delivering and when to expect them.

const SIGNED_OUT: FormState = { status: "error", message: "Your session has ended. Please sign in again." };
const FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };
const BUCKET = "delivery-photos";

function refusal(error: { code?: string; message: string }): FormState {
  if (error.code === "P0001") return { status: "error", message: `${error.message}.` };
  if (error.code === "42501") return { status: "error", message: "We couldn't find that meal." };
  logError("dispatch action failed", { error });
  return FAILED;
}

async function session() {
  const s = await kitchenOrNull();
  return s?.kitchen ? { supabase: s.supabase, kitchen: s.kitchen } : null;
}

function done(message: string): FormState {
  revalidatePath("/kitchen/deliveries");
  revalidatePath("/kitchen/orders");
  return { status: "success", message };
}

export async function dispatchDelivery(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = dispatchSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const s = await session();
  if (!s) return SIGNED_OUT;
  const d = parsed.data;
  const { error } = await s.supabase.rpc("dispatch_delivery", {
    p_delivery: d.deliveryId,
    p_courier: d.courier,
    p_eta_from: d.etaFrom,
    p_eta_to: d.etaTo,
  });
  if (error) return refusal(error);
  await emailOutForDelivery(d.deliveryId);
  return done("Marked out for delivery.");
}

export async function markDelivered(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = deliveryIdSchema.safeParse({ deliveryId: form.get("deliveryId") });
  if (!parsed.success) return FAILED;
  const photo = form.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  let bytes: Uint8Array | null = null;
  let type: { ext: string; mime: string } | null = null;
  if (hasPhoto) {
    if (photo.size > MAX_DOCUMENT_BYTES) {
      return { status: "error", errors: { photo: "That photo is over 10 MB. Try a smaller one." } };
    }
    bytes = new Uint8Array(await photo.arrayBuffer());
    type = detectDocumentType(bytes);
    if (!type || !type.mime.startsWith("image/")) {
      return { status: "error", errors: { photo: "Please choose a photo (JPEG, PNG, WebP or HEIC)." } };
    }
  }

  const s = await session();
  if (!s) return SIGNED_OUT;
  let path: string | null = null;
  if (bytes && type) {
    path = `${s.kitchen.id}/${parsed.data.deliveryId}-${crypto.randomUUID()}.${type.ext}`;
    const upload = await s.supabase.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: type.mime, upsert: false });
    if (upload.error) {
      logError("delivery photo upload failed", { deliveryId: parsed.data.deliveryId, error: upload.error });
      return FAILED;
    }
  }
  const { error } = await s.supabase.rpc("mark_delivered", {
    p_delivery: parsed.data.deliveryId,
    // The generated type says string; the function takes null for "no photo".
    p_photo_path: path as string,
  });
  if (error) {
    if (path) await s.supabase.storage.from(BUCKET).remove([path]);
    return refusal(error);
  }
  return done(path ? "Delivered, with the photo." : "Delivered.");
}

export async function markFailed(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = failSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { error } = await s.supabase.rpc("mark_delivery_failed", {
    p_delivery: parsed.data.deliveryId,
    p_reason: parsed.data.reason,
  });
  if (error) return refusal(error);
  return done("Marked as not delivered.");
}

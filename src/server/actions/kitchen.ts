"use server";

import { isServiceCity } from "@/server/cities";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { VENDOR_AGREEMENT_VERSION } from "@/lib/legal/vendor-agreement";
import { formDataToObject, fieldErrors } from "@/lib/validation/waitlist";
import {
  detectDocumentType,
  documentSchema,
  kitchenDetailsSchema,
  MAX_DOCUMENT_BYTES,
} from "@/lib/validation/kitchen";
import type { FormState } from "@/server/actions/form-state";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { logError } from "@/lib/log";

const SIGNED_OUT: FormState = { status: "error", message: "Your session has ended. Please sign in again." };
const FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };
const BUCKET = "vendor-documents";

/** Creates the kitchen on first save, then updates its details. */
export async function saveKitchenDetails(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = kitchenDetailsSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  if (!(await isServiceCity(parsed.data.city))) {
    return { status: "error", errors: { city: "Please choose a city from the list." }, values: raw };
  }
  const session = await kitchenOrNull();
  if (!session) return SIGNED_OUT;
  const { supabase, kitchen } = session;
  const d = parsed.data;

  if (!kitchen) {
    const { error } = await supabase.rpc("create_my_kitchen", {
      p_business_name: d.businessName,
      p_base_city: d.city,
      p_phone: d.phone,
    });
    if (error) {
      logError("create kitchen failed", { code: error.code, message: error.message });
      return error.code === "42501"
        ? { status: "error", message: "Admin accounts cannot own a kitchen. Sign in with another email." }
        : FAILED;
    }
    if (d.about) await supabase.from("vendors").update({ about: d.about }).eq("owner_id", session.user.id);
    revalidatePath("/kitchen");
    // On to the next sign-up step.
    redirect("/kitchen?step=documents");
  } else {
    const { error } = await supabase
      .from("vendors")
      .update({ business_name: d.businessName, base_city: d.city, phone: d.phone, about: d.about ?? null })
      .eq("id", kitchen.id);
    if (error) return FAILED;
  }
  revalidatePath("/kitchen");
  return { status: "success", message: "Saved." };
}

/** Uploads a permit or certificate to the private bucket and records it for review. */
export async function uploadKitchenDocument(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = { kind: String(form.get("kind") ?? ""), expiresOn: String(form.get("expiresOn") ?? "") };
  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", errors: { file: "Please choose a file." }, values: raw };
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return {
      status: "error",
      errors: { file: "That file is over 10 MB. Try a smaller photo or a PDF." },
      values: raw,
    };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectDocumentType(bytes);
  if (!type) {
    return {
      status: "error",
      errors: { file: "Please upload a PDF or a photo (JPEG, PNG, WebP or HEIC)." },
      values: raw,
    };
  }

  const session = await kitchenOrNull();
  if (!session) return SIGNED_OUT;
  const { supabase, kitchen } = session;
  if (!kitchen) return { status: "error", message: "Save your kitchen details first." };

  const path = `${kitchen.id}/${crypto.randomUUID()}.${type.ext}`;
  const upload = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: type.mime, upsert: false });
  if (upload.error) {
    logError("document upload failed", { vendorId: kitchen.id, message: upload.error.message });
    return FAILED;
  }
  const { error } = await supabase.from("vendor_documents").insert({
    vendor_id: kitchen.id,
    kind: parsed.data.kind,
    storage_path: path,
    file_name: file.name.slice(0, 200) || `document.${type.ext}`,
    expires_on: parsed.data.expiresOn,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return FAILED;
  }
  revalidatePath("/kitchen");
  return { status: "success", message: "Uploaded. We'll check it when you submit." };
}

/** Removes a document that has not been accepted yet, with its file. */
export async function removeKitchenDocument(form: FormData) {
  const id = String(form.get("documentId") ?? "");
  const session = await kitchenOrNull();
  if (!session?.kitchen) return;
  const { supabase } = session;
  const { data: doc } = await supabase
    .from("vendor_documents")
    .select("storage_path, status")
    .eq("id", id)
    .maybeSingle();
  if (!doc || doc.status === "accepted") return;
  const { error } = await supabase.from("vendor_documents").delete().eq("id", id);
  if (!error) await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  revalidatePath("/kitchen");
}

export async function acceptVendorAgreement(_prev: FormState, form: FormData): Promise<FormState> {
  if (form.get("agree") !== "on") {
    return { status: "error", errors: { agree: "Tick the box to accept the agreement." } };
  }
  const session = await kitchenOrNull();
  if (!session) return SIGNED_OUT;
  const { error } = await session.supabase.rpc("accept_vendor_agreement", {
    p_version: VENDOR_AGREEMENT_VERSION,
  });
  if (error) return FAILED;
  revalidatePath("/kitchen");
  // Back to the portal, which opens the next step.
  redirect("/kitchen?agreed=1");
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState passes the previous state.
export async function submitKitchenForReview(_prev: FormState): Promise<FormState> {
  const session = await kitchenOrNull();
  if (!session) return SIGNED_OUT;
  const { error } = await session.supabase.rpc("submit_my_kitchen");
  if (error) {
    // The database explains what is missing (agreement, documents) in plain words.
    return { status: "error", message: error.code === "P0001" ? `${error.message}.` : FAILED.message };
  }
  revalidatePath("/kitchen");
  return { status: "success", message: "Sent for review. We'll email you when we've checked it." };
}

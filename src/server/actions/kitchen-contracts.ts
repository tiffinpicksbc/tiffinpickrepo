"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contractSchema, signContractSchema } from "@/lib/legal/kitchen-contract";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { sendEmail } from "@/server/email";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { createServiceClient } from "@/server/supabase/service";

const FAILED: FormState = { status: "error", message: "That didn't save. Please try again." };

function refresh(vendorId: string) {
  revalidatePath(`/admin/kitchens/${vendorId}/contract`);
  revalidatePath("/kitchen/contract");
  revalidatePath("/kitchen");
}

/** Admin: starts the kitchen's contract or changes its draft (save_kitchen_contract() checks and audits). */
export async function saveContract(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = contractSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return FAILED;
  const d = parsed.data;
  const { error } = await admin.supabase.rpc("save_kitchen_contract", {
    p_vendor: d.vendorId,
    p_title: d.title,
    p_body: d.body,
    p_id: d.id,
  });
  if (error?.code === "23505") {
    return { status: "error", message: "This kitchen already has a contract in progress.", values: raw };
  }
  if (error?.code === "P0002") {
    return { status: "error", message: "This contract was sent already, so it can't change.", values: raw };
  }
  if (error) {
    logError("save_kitchen_contract failed", { code: error.code });
    return { ...FAILED, values: raw };
  }
  refresh(d.vendorId);
  return { status: "success", message: "Draft saved. The kitchen can't see it until you send it." };
}

const idSchema = z.object({ id: z.uuid(), vendorId: z.uuid() });

/** Admin: sends the draft and emails the kitchen's owner a link to read and sign it. */
export async function sendContract(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { id, vendorId } = parsed.data;
  const { data: ownerId, error } = await admin.supabase.rpc("send_kitchen_contract", { p_id: id });
  if (error || !ownerId) {
    logError("send_kitchen_contract failed", { code: error?.code });
    refresh(vendorId);
    return;
  }
  const { data } = await createServiceClient().auth.admin.getUserById(ownerId);
  const to = data?.user?.email;
  if (to) {
    await sendEmail({
      to,
      subject: "Your Tiffin Picks agreement is ready to sign",
      text: [
        "Hello,",
        "We've prepared your kitchen's agreement with Tiffin Picks. Please read it and sign it in your kitchen portal:",
        `${site.url}/kitchen/contract`,
        "It is still a draft that a lawyer will review; we'll send you the reviewed version when it's ready.",
        "Questions? Reply to this email.",
        "Tiffin Picks",
      ].join("\n\n"),
      idempotencyKey: `kitchen-contract/${id}`,
    });
  }
  refresh(vendorId);
}

/** Admin: withdraws the draft or the contract waiting for a signature, so a corrected one can be written. */
export async function withdrawContract(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("withdraw_kitchen_contract", { p_id: parsed.data.id });
  if (error) logError("withdraw_kitchen_contract failed", { code: error.code });
  refresh(parsed.data.vendorId);
}

/** Kitchen owner: signs the contract sent to them by typing their name. */
export async function signContract(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = signContractSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const session = await kitchenOrNull();
  if (!session?.kitchen) return { status: "error", message: "Please sign in again." };
  const { error } = await session.supabase.rpc("sign_kitchen_contract", {
    p_id: parsed.data.id,
    p_name: parsed.data.name,
  });
  if (error) {
    if (error.code !== "P0002") logError("sign_kitchen_contract failed", { code: error.code });
    return {
      status: "error",
      message: "That didn't go through. Reload the page and try again.",
      values: raw,
    };
  }
  refresh(session.kitchen.id);
  // The page then shows the signed copy in place of the form.
  return { status: "success", message: "Signed. Thank you! A copy stays on this page." };
}

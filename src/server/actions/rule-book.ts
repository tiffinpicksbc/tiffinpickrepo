"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ruleBookSchema } from "@/lib/legal/kitchen-rule-book";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { sendEmail } from "@/server/email";
import { currentRuleBook } from "@/server/rule-book";
import { createServiceClient } from "@/server/supabase/service";

/** Admin: saves the rule book's text as a new version (save_kitchen_rule_book(), audited). */
export async function saveRuleBook(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = ruleBookSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Your session has ended. Please sign in again." };
  const { data, error } = await admin.supabase.rpc("save_kitchen_rule_book", { p_body: parsed.data.body });
  if (error) {
    logError("save_kitchen_rule_book failed", { code: error.code });
    return { status: "error", message: "That didn't save. Please try again.", values: raw };
  }
  revalidatePath("/admin/rule-book");
  return { status: "success", message: `Saved as version ${data}. Kitchens see it only when you share it.` };
}

const shareSchema = z.object({ vendorId: z.uuid() });

/**
 * Admin: shares the latest rule book with one kitchen, numbers filled in as they are today, and emails the owner a
 * link to read it in the portal.
 */
export async function shareRuleBook(form: FormData): Promise<void> {
  const parsed = shareSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { vendorId } = parsed.data;
  const book = await currentRuleBook();
  let version = book.version;
  if (version === 0) {
    // Nobody saved a version yet: the standard text becomes version 1, so the copy points at a stored version.
    const { data, error } = await admin.supabase.rpc("save_kitchen_rule_book", { p_body: book.body });
    if (error || !data) {
      logError("save_kitchen_rule_book failed", { code: error?.code });
      redirect(`/admin/kitchens/${vendorId}?rulebook=failed`);
    }
    version = data;
  }
  const { data: ownerId, error } = await admin.supabase.rpc("share_kitchen_rule_book", {
    p_vendor: vendorId,
    p_version: version,
    p_body: book.rendered,
  });
  if (error || !ownerId) {
    logError("share_kitchen_rule_book failed", { code: error?.code });
    redirect(`/admin/kitchens/${vendorId}?rulebook=failed`);
  }
  const { data } = await createServiceClient().auth.admin.getUserById(ownerId);
  const to = data?.user?.email;
  if (to) {
    await sendEmail({
      to,
      subject: "How Tiffin Picks works: your kitchen rule book",
      text: [
        "Hello,",
        "As you asked, here is our kitchen rule book: how commission, credits, payouts and cancellations work. Read it in your kitchen portal:",
        `${site.url}/kitchen/rule-book`,
        "It is still a draft that a lawyer will review. Questions? Reply to this email.",
        "Tiffin Picks",
      ].join("\n\n"),
      idempotencyKey: `kitchen-rule-book/${vendorId}/${version}/${Date.now()}`,
    });
  }
  revalidatePath(`/admin/kitchens/${vendorId}`);
  revalidatePath("/kitchen/rule-book");
  redirect(`/admin/kitchens/${vendorId}?rulebook=shared`);
}

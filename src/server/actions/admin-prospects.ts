"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PROSPECT_STATUSES } from "@/lib/prospects/status";
import { formDataToObject } from "@/lib/validation/waitlist";
import { logError } from "@/lib/log";
import { adminOrNull } from "@/server/admin/auth";
import { checkWebsite } from "@/server/prospects/fetch-page";
import { findMoreProspects as findMore } from "@/server/prospects/find-more";
import { outreachFooter, withFooter } from "@/lib/prospects/email";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import type { FormState } from "@/server/actions/form-state";

const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(PROSPECT_STATUSES),
  notes: z.string().max(1000).optional().default(""),
});
const idSchema = z.object({ id: z.string().uuid() });

/** Records outreach (set_prospect_status() checks the admin and writes the audit entry). */
export async function setProspectStatus(form: FormData): Promise<void> {
  const parsed = statusSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_prospect_status", {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes,
  });
  if (error) logError("set_prospect_status failed", { code: error.code });
  revalidatePath("/admin/prospects");
}

/** "Check for updates": reads the provider's website and stores what it found for the admin to review. */
export async function checkProspect(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { data: prospect } = await admin.supabase
    .from("kitchen_prospects")
    .select("website")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!prospect) return;
  const found = await checkWebsite(prospect.website);
  const { error } = await admin.supabase.rpc("record_prospect_check", {
    p_id: parsed.data.id,
    p_found: found,
  });
  if (error) logError("record_prospect_check failed", { code: error.code });
  revalidatePath("/admin/prospects");
}

/** "Use these": copies what the last check found onto the prospect (apply_prospect_check(), audited). */
export async function applyProspectCheck(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("apply_prospect_check", { p_id: parsed.data.id });
  if (error) logError("apply_prospect_check failed", { code: error.code });
  revalidatePath("/admin/prospects");
  revalidatePath("/tiffin", "layout");
}

/** "Find more": searches the web for the next few cities and adds the tiffin services it finds. */
export async function findMoreProspects(): Promise<FormState> {
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Your session has ended. Please sign in again." };
  const result = await findMore(admin.supabase);
  revalidatePath("/admin/prospects");
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.reason === "not_configured"
          ? "Searching isn't set up yet: add the BRAVE_SEARCH_API_KEY secret in Cloudflare."
          : "The search didn't answer. Please try again in a minute.",
    };
  }
  const { cities, results, checked, added } = result;
  return {
    status: "success",
    message: `Searched ${cities.join(", ")}: ${results} results, ${checked} new websites opened, ${added} added. Press again for the next cities.`,
  };
}

const addressSchema = z.object({ address: z.string().trim().min(10).max(300) });

/** The business mailing address every outreach email carries (set_business_mailing_address(), audited). */
export async function setMailingAddress(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: { address: "Enter the full mailing address." }, values: raw };
  }
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Your session has ended. Please sign in again." };
  const { error } = await admin.supabase.rpc("set_business_mailing_address", {
    p_address: parsed.data.address,
  });
  if (error) {
    logError("set_business_mailing_address failed", { code: error.code });
    return { status: "error", message: "Could not save the address. Please try again.", values: raw };
  }
  revalidatePath("/admin/prospects", "layout");
  return { status: "success", message: "Saved." };
}

const emailSchema = z.object({
  id: z.string().uuid(),
  key: z.string().uuid(),
  to: z.string().trim().toLowerCase().email().max(200),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(20).max(5000),
});

/**
 * Sends one invitation from hello@tiffinpicks.ca: the admin's subject and message plus the fixed footer (mailing
 * address and opt-out link), then records it (record_prospect_email(), audited). Refused for prospects who opted
 * out, declined or aren't a tiffin service. The form's one-time key stops a double press sending twice.
 */
export async function sendProspectEmail(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      errors[field] ??=
        field === "to"
          ? "Enter their email address."
          : field === "subject"
            ? "Write a subject."
            : field === "message"
              ? "Write a message (at least 20 characters)."
              : "Please reload the page and try again.";
    }
    return { status: "error", errors, values: raw };
  }
  const { id, key, to, subject, message } = parsed.data;
  const admin = await adminOrNull();
  if (!admin)
    return { status: "error", message: "Your session has ended. Please sign in again.", values: raw };
  const [{ data: emailable }, { data: prospect }, { data: settings }] = await Promise.all([
    admin.supabase.rpc("prospect_emailable", { p_id: id }),
    admin.supabase.from("kitchen_prospects").select("unsubscribe_token").eq("id", id).maybeSingle(),
    admin.supabase.from("platform_settings").select("business_mailing_address").maybeSingle(),
  ]);
  if (!emailable || !prospect) {
    return {
      status: "error",
      message: "This business asked not to be emailed, or isn't one to email.",
      values: raw,
    };
  }
  if (!settings?.business_mailing_address) {
    return {
      status: "error",
      message: "Add the business mailing address on the Prospects page first.",
      values: raw,
    };
  }
  const stopLink = `${site.url}/stop-emails?t=${prospect.unsubscribe_token}`;
  const text = withFooter(
    message,
    outreachFooter(settings.business_mailing_address, site.contactEmail, site.url, stopLink),
  );
  const sent = await sendEmail({
    to,
    subject,
    text,
    idempotencyKey: `prospect-email/${key}`,
    headers: { "List-Unsubscribe": `<${stopLink}>, <mailto:${site.contactEmail}?subject=stop>` },
  });
  if (!sent.sent) {
    return {
      status: "error",
      message:
        sent.reason === "not_configured"
          ? "Email isn't set up yet: add the RESEND_API_KEY secret in Cloudflare."
          : "The email didn't go. Please try again.",
      values: raw,
    };
  }
  const { error } = await admin.supabase.rpc("record_prospect_email", {
    p_id: id,
    p_to: to,
    p_subject: subject,
    p_body: text,
    p_resend_id: sent.id,
  });
  if (error) logError("record_prospect_email failed", { code: error.code });
  revalidatePath("/admin/prospects", "layout");
  return { status: "success", message: `Sent to ${to}.` };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PROSPECT_STATUSES } from "@/lib/prospects/status";
import { formDataToObject } from "@/lib/validation/waitlist";
import { logError } from "@/lib/log";
import { adminOrNull } from "@/server/admin/auth";
import { checkWebsite, readSite } from "@/server/prospects/fetch-page";
import { businessName, instagramHandle } from "@/lib/prospects/discover";
import { CHECK_ALL_BATCH, fillsMissingContact } from "@/lib/prospects/contact";
import { readableWebsite } from "@/lib/prospects/extract";
import { isServiceCity } from "@/server/cities";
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

/**
 * "Check all websites": reads the next CHECK_ALL_BATCH prospects' websites (checked longest ago first, together),
 * records each check and fills in a missing phone or email by itself (fillsMissingContact()); a different value
 * waits for "Use these". Joined, not-a-fit and do-not-contact prospects are skipped.
 */
export async function checkAllProspects(): Promise<FormState> {
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Your session has ended. Please sign in again." };
  const { data: rows, error } = await admin.supabase
    .from("kitchen_prospects")
    .select("id, website, phone, email, latest_check_at")
    .not("website", "is", null)
    .not("status", "in", "(joined,not_a_fit,do_not_contact)")
    .order("latest_check_at", { ascending: true, nullsFirst: true })
    .limit(200);
  if (error) {
    logError("check_all_prospects failed", { code: error.code });
    return { status: "error", message: "We couldn't load the list. Please try again." };
  }
  const readable = (rows ?? []).filter((r) => readableWebsite(r.website));
  const batch = readable.slice(0, CHECK_ALL_BATCH);
  if (batch.length === 0) return { status: "success", message: "No prospect has a website we can read." };
  const results = await Promise.all(
    batch.map(async (row) => {
      const found = await checkWebsite(row.website);
      const { error: recordError } = await admin.supabase.rpc("record_prospect_check", {
        p_id: row.id,
        p_found: found,
      });
      if (recordError) {
        logError("record_prospect_check failed", { code: recordError.code });
        return "failed";
      }
      if ("error" in found) return "failed";
      if (!fillsMissingContact(row, found)) return found.phone || found.email ? "review" : "nothing";
      const { error: applyError } = await admin.supabase.rpc("apply_prospect_check", { p_id: row.id });
      if (applyError) logError("apply_prospect_check failed", { code: applyError.code });
      return applyError ? "review" : "filled";
    }),
  );
  revalidatePath("/admin/prospects");
  revalidatePath("/tiffin", "layout");
  const count = (r: string) => results.filter((x) => x === r).length;
  const parts = [
    `${count("filled")} filled in`,
    `${count("review")} to check by hand ("Use these")`,
    `${count("nothing")} with no phone or email on their site`,
    `${count("failed")} didn't answer`,
  ];
  const left =
    readable.filter((r) => !r.latest_check_at).length - batch.filter((r) => !r.latest_check_at).length;
  return {
    status: "success",
    message: `Checked ${batch.length} websites: ${parts.join(", ")}. ${
      left > 0
        ? `${left} never checked yet: press again.`
        : "Every website has been checked; pressing again re-checks the oldest."
    }`,
  };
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
          ? "Searching isn't set up yet: add the BRAVE_SEARCH_API_KEY secret in Cloudflare, or use Add from a link."
          : result.reason === "monthly_limit"
            ? "That's this month's free searches used up. Use Add from a link until next month."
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

const linkSchema = z.object({
  link: z.string().trim().url().max(500),
  city: z.string().trim().min(2).max(60),
  name: z.string().trim().max(120).optional().default(""),
  kind: z.enum(["tiffin_service", "restaurant"]).default("tiffin_service"),
});

/**
 * "Add from a link": the admin pastes a business's website, Instagram or Facebook link; the server reads the website
 * (if it is one we may read) for its name, phone, email and cities, and adds it (add_prospect(), audited).
 */
export async function addProspectFromLink(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = linkSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      errors[field] ??= field === "link" ? "Paste the full link, starting with https://" : "Choose the city.";
    }
    return { status: "error", errors, values: raw };
  }
  const { link, city, kind } = parsed.data;
  const admin = await adminOrNull();
  if (!admin)
    return { status: "error", message: "Your session has ended. Please sign in again.", values: raw };
  if (!(await isServiceCity(city)))
    return { status: "error", errors: { city: "Choose the city." }, values: raw };

  const instagram = instagramHandle(link);
  const url = readableWebsite(link);
  let found: { name?: string; phone?: string; email?: string; serves: string[] } = { serves: [] };
  if (url) {
    const site = await readSite(url);
    if (!("error" in site)) {
      const read = site.found;
      found = {
        name: businessName(site.home, url),
        phone: read.phone,
        email: read.email,
        serves: read.serves,
      };
    }
  }
  const name = parsed.data.name || found.name || instagram;
  if (!name) {
    return {
      status: "error",
      errors: { name: "We can't read that page: type the business name." },
      values: raw,
    };
  }
  const { data: id, error } = await admin.supabase.rpc("add_prospect", {
    p_name: name,
    p_kind: kind,
    p_city: city,
    p_serves: found.serves,
    p_website: url ? `${url.protocol}//${url.host}/` : undefined,
    p_instagram: instagram ?? undefined,
    p_phone: found.phone,
    p_email: found.email,
    p_source_url: link,
  });
  if (error) {
    logError("add_prospect failed", { code: error.code });
    return { status: "error", message: "Could not add it. Please try again.", values: raw };
  }
  revalidatePath("/admin/prospects");
  if (!id) return { status: "error", message: `${name} is already on the list.`, values: raw };
  return { status: "success", message: `Added ${name}. Check its details below.` };
}

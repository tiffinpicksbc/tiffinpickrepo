"use server";

import { cityOptions, serviceCities } from "@/server/cities";
import { resolveWhere } from "@/lib/geo/towns";
import { kitchensHref } from "@/lib/geo/where";

import { CONSENT_VERSION, CUSTOMER_CONSENT_TEXT, KITCHEN_CONSENT_TEXT } from "@/lib/validation/consent";
import {
  customerWaitlistSchema,
  deliveryCities,
  fieldErrors,
  formDataToObject,
  kitchenInterestSchema,
} from "@/lib/validation/waitlist";
import { HONEYPOT_FIELD, type FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { createServiceClient } from "@/server/supabase/service";
import { logError } from "@/lib/log";
import { signedInEmail } from "@/server/waitlist-account";
import { cookies } from "next/headers";
import { z } from "zod";
import { isResendTooSoon } from "@/lib/auth-errors";
import { exactEmailPattern } from "@/lib/email-match";
import { site } from "@/lib/site";
import { createSessionClient } from "@/server/supabase/session";
import { redirect } from "next/navigation";
import { REFERRAL_COOKIE, isReferralCode } from "@/lib/marketplace/credits";

const UNIQUE_VIOLATION = "23505";
const RATE_LIMITED = "Too many attempts from your connection. Please try again in a few minutes.";
const FAILED = "Something went wrong on our side. Please try again.";

function consent(given: boolean, text: string) {
  return given
    ? {
        consent_email: true,
        consent_text: text,
        consent_version: CONSENT_VERSION,
        consent_at: new Date().toISOString(),
      }
    : { consent_email: false };
}

export async function joinCustomerWaitlist(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["diets"]) as Record<string, string | string[]>;
  // Bots fill every field. Pretend it worked and store nothing.
  if (raw[HONEYPOT_FIELD]) return { status: "success" };
  // Sign-up's second step: always the signed-in account's email, never one typed in the form.
  const accountEmail = await signedInEmail();
  if (!accountEmail) return { status: "error", message: "Please sign in first.", values: raw };
  raw.email = accountEmail;

  const parsed = customerWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }
  const where = resolveWhere(parsed.data, await cityOptions());
  if (!where.ok) return { status: "error", errors: { [where.field]: where.message }, values: raw };
  if (!(await allowRequest("customer-waitlist"))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }

  const d = parsed.data;
  // The table keeps its original name; it holds every customer, students or not.
  const { error } = await createServiceClient()
    .from("waitlist_students")
    .insert({
      email: d.email,
      city: where.city,
      town: where.town,
      campus: d.campus ?? null,
      diets: d.diets,
      ...consent(d.consentEmail, CUSTOMER_CONSENT_TEXT),
    });

  // Already signed up: update their own details (city, campus, diets; consent only if given now).
  if (error?.code === UNIQUE_VIOLATION) {
    const { error: updateError } = await createServiceClient()
      .from("waitlist_students")
      .update({
        city: where.city,
        town: where.town,
        campus: d.campus ?? null,
        diets: d.diets,
        ...(d.consentEmail ? consent(true, CUSTOMER_CONSENT_TEXT) : {}),
      })
      .ilike("email", exactEmailPattern(accountEmail))
      .is("deleted_at", null);
    if (updateError) {
      logError("customer waitlist update failed", { code: updateError.code });
      return { status: "error", message: FAILED, values: raw };
    }
    redirect(kitchensHref(where));
  }
  if (error) {
    logError("customer waitlist insert failed", { code: error.code });
    return { status: "error", message: FAILED, values: raw };
  }
  await recordReferral(d.email, d.inviteCode);
  redirect(kitchensHref(where));
}

/**
 * Sign up in one go (founder, 2026-12-24: "If not already signed up then show details to enter right there"): email,
 * city, campus, diets, consent and invite code on one screen. This checks them and emails the code; `finishSignUp`
 * checks the code and saves them. The email's link still works and opens the details step (`/account/welcome`).
 */
export async function startSignUp(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["diets"]) as Record<string, string | string[]>;
  if (raw[HONEYPOT_FIELD]) return { status: "success", values: raw };
  const parsed = customerWaitlistSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const where = resolveWhere(parsed.data, await cityOptions());
  if (!where.ok) return { status: "error", errors: { [where.field]: where.message }, values: raw };
  if (!(await allowRequest("account-login", 5, 900))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${site.url}/auth/confirm?next=${encodeURIComponent(where.city ? `/account/welcome?city=${where.city}` : "/account/welcome")}`,
    },
  });
  if (error && !isResendTooSoon(error)) {
    logError("sign-up code failed", { message: error.message });
    return {
      status: "error",
      message: "We could not send the email. Please try again in a few minutes.",
      values: raw,
    };
  }
  return { status: "success", values: { ...raw, email: parsed.data.email } };
}

const codeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6,10}$/));

/** The code from the sign-up email: signs in, then saves the details, or says the email was already registered. */
export async function finishSignUp(_prev: FormState, form: FormData): Promise<FormState> {
  // the details to carry into the next try, without the code (a wrong one must not come back as a hidden field)
  const raw = formDataToObject(form, ["diets"]) as Record<string, string | string[]>;
  const code = codeSchema.safeParse(raw.code ?? "");
  delete raw.code;
  const parsed = customerWaitlistSchema.safeParse(raw);
  if (!code.success)
    return { status: "error", errors: { code: "Enter the code from the email." }, values: raw };
  if (!parsed.success) return { status: "error", message: FAILED, values: raw };
  const where = resolveWhere(parsed.data, await cityOptions());
  if (!where.ok) return { status: "error", message: FAILED, values: raw };
  if (!(await allowRequest("email-code", 10, 900))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: code.data,
    type: "email",
  });
  const accountEmail = data.user?.email;
  if (error || !accountEmail) {
    return {
      status: "error",
      errors: { code: "That code didn't work. Check it, or use the newest email (each code works once)." },
      values: raw,
    };
  }
  const db = createServiceClient();
  const { data: existing } = await db
    .from("waitlist_students")
    .select("city, town")
    .ilike("email", exactEmailPattern(accountEmail))
    .is("deleted_at", null)
    .maybeSingle();
  // Already registered (founder: "if I was already registered say i was registered already"): keep their details.
  if (existing?.city || existing?.town) redirect(`${kitchensHref(existing)}&registered=1`);

  const d = parsed.data;
  const { error: insertError } = await db.from("waitlist_students").insert({
    email: accountEmail,
    city: where.city,
    town: where.town,
    campus: d.campus ?? null,
    diets: d.diets,
    ...consent(d.consentEmail, CUSTOMER_CONSENT_TEXT),
  });
  if (insertError && insertError.code !== UNIQUE_VIOLATION) {
    logError("sign-up insert failed", { code: insertError.code });
    // Signed in already: the details step lets them finish.
    redirect(where.city ? `/account/welcome?city=${where.city}` : "/account/welcome");
  }
  await recordReferral(accountEmail, d.inviteCode);
  redirect(kitchensHref(where));
}

/**
 * A new sign-up with a friend's invite code: typed into the form, or remembered from their link (cookie set by
 * /r/<code>). Never blocks joining.
 */
async function recordReferral(email: string, typed?: string) {
  const jar = await cookies();
  const fromLink = jar.get(REFERRAL_COOKIE)?.value;
  if (fromLink) jar.delete(REFERRAL_COOKIE);
  const code = typed ?? fromLink;
  if (!code) return;
  if (!isReferralCode(code)) return;
  const { error } = await createServiceClient().rpc("record_referral", { p_code: code, p_email: email });
  if (error) logError("record_referral failed", { code: error.code });
}

export async function submitKitchenInterest(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["deliveryAreas"]) as Record<string, string | string[]>;
  if (raw[HONEYPOT_FIELD]) return { status: "success" };

  const parsed = kitchenInterestSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }
  const known = new Set((await serviceCities()).map((c) => c.value));
  if (!known.has(parsed.data.city)) {
    return { status: "error", errors: { city: "Please choose a city from the list." }, values: raw };
  }
  if (parsed.data.deliveryAreas.some((a) => !known.has(a))) {
    return { status: "error", errors: { deliveryAreas: "Please pick cities from the list." }, values: raw };
  }
  if (!(await allowRequest("kitchen-interest"))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }

  const d = parsed.data;
  const { error } = await createServiceClient()
    .from("waitlist_vendors")
    .insert({
      contact_name: d.contactName,
      business_name: d.businessName ?? null,
      email: d.email,
      phone: d.phone,
      city: d.city,
      delivery_areas: deliveryCities(d),
      permit_status: d.permitStatus,
      ...consent(d.consentEmail, KITCHEN_CONSENT_TEXT),
    });

  if (error && error.code !== UNIQUE_VIOLATION) {
    logError("kitchen interest insert failed", { code: error.code });
    return { status: "error", message: FAILED, values: raw };
  }
  return { status: "success" };
}

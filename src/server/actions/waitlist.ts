"use server";

import { isServiceCity, serviceCities } from "@/server/cities";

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
  // Signed in: the account's email, never one typed in the form.
  const accountEmail = await signedInEmail();
  if (accountEmail) raw.email = accountEmail;

  const parsed = customerWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }
  if (!(await isServiceCity(parsed.data.city))) {
    return { status: "error", errors: { city: "Please choose your city from the list." }, values: raw };
  }
  if (!(await allowRequest("customer-waitlist"))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }

  const d = parsed.data;
  // The table keeps its original name; it holds every customer, students or not.
  const { error } = await createServiceClient()
    .from("waitlist_students")
    .insert({
      email: d.email,
      city: d.city,
      campus: d.campus ?? null,
      diets: d.diets,
      ...consent(d.consentEmail, CUSTOMER_CONSENT_TEXT),
    });

  // Signed in and already on the list: update their own place (city, campus, diets; consent only if given now).
  if (error?.code === UNIQUE_VIOLATION && accountEmail) {
    const { error: updateError } = await createServiceClient()
      .from("waitlist_students")
      .update({
        city: d.city,
        campus: d.campus ?? null,
        diets: d.diets,
        ...(d.consentEmail ? consent(true, CUSTOMER_CONSENT_TEXT) : {}),
      })
      .eq("email", accountEmail)
      .is("deleted_at", null);
    if (updateError) {
      logError("customer waitlist update failed", { code: updateError.code });
      return { status: "error", message: FAILED, values: raw };
    }
    return { status: "success", message: "updated" };
  }
  // Same reply for a repeat sign-up, so the form never reveals who is on the list.
  if (error && error.code !== UNIQUE_VIOLATION) {
    logError("customer waitlist insert failed", { code: error.code });
    return { status: "error", message: FAILED, values: raw };
  }
  if (!error) await recordReferral(d.email, d.inviteCode);
  return { status: "success" };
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

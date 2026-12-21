"use server";

import { CONSENT_VERSION, STUDENT_CONSENT_TEXT, VENDOR_CONSENT_TEXT } from "@/lib/validation/consent";
import {
  fieldErrors,
  formDataToObject,
  studentWaitlistSchema,
  vendorInterestSchema,
} from "@/lib/validation/waitlist";
import { HONEYPOT_FIELD, type FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { createServiceClient } from "@/server/supabase/service";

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

export async function joinStudentWaitlist(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["cuisines"]) as Record<string, string | string[]>;
  // Bots fill every field. Pretend it worked and store nothing.
  if (raw[HONEYPOT_FIELD]) return { status: "success" };

  const parsed = studentWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }
  if (!(await allowRequest("student-waitlist"))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }

  const d = parsed.data;
  const { error } = await createServiceClient()
    .from("waitlist_students")
    .insert({
      email: d.email,
      first_name: d.firstName ?? null,
      postal_prefix: d.postalCode ?? null,
      campus: d.campus ?? null,
      diet: d.diet,
      cuisines: d.cuisines,
      budget_range: d.budget ?? null,
      preferred_start: d.startDate ?? null,
      phone: d.phone ?? null,
      ...consent(d.consentEmail, STUDENT_CONSENT_TEXT),
    });

  // Same reply for a repeat sign-up, so the form never reveals who is on the list.
  if (error && error.code !== UNIQUE_VIOLATION) {
    console.error("student waitlist insert failed", error.code);
    return { status: "error", message: FAILED, values: raw };
  }
  return { status: "success" };
}

export async function submitVendorInterest(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["cuisines"]) as Record<string, string | string[]>;
  if (raw[HONEYPOT_FIELD]) return { status: "success" };

  const parsed = vendorInterestSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  }
  if (!(await allowRequest("vendor-interest"))) {
    return { status: "error", message: RATE_LIMITED, values: raw };
  }

  const d = parsed.data;
  const { error } = await createServiceClient()
    .from("waitlist_vendors")
    .insert({
      business_name: d.businessName,
      contact_name: d.contactName,
      email: d.email,
      phone: d.phone,
      cuisines: d.cuisines,
      delivery_areas: d.deliveryAreas,
      permit_status: d.permitStatus,
      permit_authority: d.permitStatus === "no" ? null : (d.permitAuthority ?? null),
      already_delivers: d.alreadyDelivers === "yes",
      daily_capacity: d.dailyCapacity ?? null,
      ...consent(d.consentEmail, VENDOR_CONSENT_TEXT),
    });

  if (error && error.code !== UNIQUE_VIOLATION) {
    console.error("vendor interest insert failed", error.code);
    return { status: "error", message: FAILED, values: raw };
  }
  return { status: "success" };
}

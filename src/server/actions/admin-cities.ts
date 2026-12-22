"use server";

import { revalidatePath } from "next/cache";
import { cityOrderingSchema, newCitySchema } from "@/lib/validation/cities";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { adminOrNull } from "@/server/admin/auth";
import { logError } from "@/lib/log";

/** Opens or closes ordering in one city. set_city_orders_open() checks the admin and writes the audit entry. */
export async function setCityOrdering(form: FormData): Promise<void> {
  const parsed = cityOrderingSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_city_orders_open", {
    p_city: parsed.data.city,
    p_open: parsed.data.open,
  });
  if (error) logError("set_city_orders_open failed", { code: error.code });
  revalidatePath("/admin/cities");
  revalidatePath("/kitchens");
}

/** Adds a city (add_service_city() checks the admin, makes its value and writes the audit entry). */
export async function addServiceCity(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = newCitySchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Your session has ended. Please sign in again." };
  const { data, error } = await admin.supabase.rpc("add_service_city", {
    p_label: parsed.data.label,
    p_region: parsed.data.region,
    p_health_authority: parsed.data.healthAuthority,
  });
  if (error) {
    if (error.code === "23505" || error.code === "22023") {
      return { status: "error", errors: { label: error.message }, values: raw };
    }
    logError("add_service_city failed", { code: error.code });
    return { status: "error", message: "Could not add the city. Please try again.", values: raw };
  }
  // Every page with a city list (sign-up forms, browse, city pages, the sitemap).
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `${parsed.data.label} added. Ordering there is closed until you open it below. Its page: /tiffin/${String(data).replaceAll("_", "-")}`,
  };
}

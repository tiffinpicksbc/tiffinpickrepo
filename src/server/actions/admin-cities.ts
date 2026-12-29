"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cityOrderingSchema, newCitySchema } from "@/lib/validation/cities";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { adminOrNull } from "@/server/admin/auth";
import { logError } from "@/lib/log";
import { serviceCities } from "@/server/cities";
import { locateCity } from "@/server/cities-locate";
import { checkNewCity } from "@/lib/geo/towns";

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
  // Picked from the place list, so a typo or a test can't go live again (founder, 2026-12-29, after "axu").
  const check = checkNewCity(parsed.data.label, raw.confirm === "yes", await serviceCities());
  if (!check.ok) {
    const message = check.errors.confirm ? "Check the city name below." : undefined;
    return { status: "error", message, errors: check.errors, values: raw };
  }
  const label = check.label;
  const { data, error } = await admin.supabase.rpc("add_service_city", {
    p_label: label,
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
  // Its map centre, for "Use my location": from the place list, else the BC geocoder (an admin can try again from the
  // list if the lookup fails).
  const centre = check.place ? { lat: check.place.lat, lng: check.place.lng } : await locateCity(label);
  if (centre) {
    const { error: centreError } = await admin.supabase.rpc("set_city_centre", {
      p_city: String(data),
      p_lat: centre.lat,
      p_lng: centre.lng,
    });
    if (centreError) logError("set_city_centre failed", { code: centreError.code });
  }
  // Every page with a city list (sign-up forms, browse, city pages, the sitemap).
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `${label} added. Ordering there opens once a kitchen delivers there. Its page: /tiffin/${String(data).replaceAll("_", "-")}.${centre ? "" : ' We couldn\'t find it on the map, so "Use my location" doesn\'t know it yet: press "Find on the map" in the list to try again.'}`,
  };
}

/** "Find on the map" for an added city without a centre: looks it up again on the BC geocoder. */
export async function findCityOnMap(form: FormData): Promise<void> {
  const city = String(form.get("city") ?? "");
  const admin = await adminOrNull();
  if (!admin) return;
  const target = (await serviceCities()).find((c) => c.value === city && !c.builtIn);
  if (!target) return;
  const centre = await locateCity(target.label);
  if (centre) {
    const { error } = await admin.supabase.rpc("set_city_centre", {
      p_city: city,
      p_lat: centre.lat,
      p_lng: centre.lng,
    });
    if (error) logError("set_city_centre failed", { code: error.code });
    else revalidatePath("/", "layout");
  }
  redirect(`/admin/cities?map=${centre ? "found" : "missing"}`);
}

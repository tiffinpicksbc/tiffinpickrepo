"use server";

import { serviceCities } from "@/server/cities";

import { revalidatePath } from "next/cache";
import {
  closedDateSchema,
  dayMenuSchema,
  dishSchema,
  parseDeliverySettings,
  planSchema,
} from "@/lib/validation/menu";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { emailKitchenClosed } from "@/server/kitchen/customer-emails";

// Menus, plans and delivery settings. Every write runs with the owner's session, so RLS limits it to their own
// kitchen as well as the checks here.

const SIGNED_OUT: FormState = { status: "error", message: "Your session has ended. Please sign in again." };
const NO_KITCHEN: FormState = { status: "error", message: "Set up your kitchen first." };
const FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };

async function ownKitchen() {
  const session = await kitchenOrNull();
  if (!session) return { error: SIGNED_OUT } as const;
  if (!session.kitchen) return { error: NO_KITCHEN } as const;
  return { supabase: session.supabase, kitchen: session.kitchen } as const;
}

export async function saveDish(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["diets", "contains", "mayContain"]);
  // A dish Tiffy drafted from a menu photo is saved only once the owner says they checked it.
  if (form.get("fromTiffy") === "1" && form.get("checked") !== "1") {
    return {
      status: "error",
      errors: { checked: "Check the dish and its allergens, then tick this box." },
      values: raw as FormState["values"],
    };
  }
  const parsed = dishSchema.safeParse(raw);
  if (!parsed.success)
    return { status: "error", errors: fieldErrors(parsed.error), values: raw as FormState["values"] };
  const own = await ownKitchen();
  if ("error" in own) return own.error!;
  const d = parsed.data;
  const row = {
    name: d.name,
    description: d.description,
    diets: d.diets,
    allergens_contains: d.contains,
    allergens_may_contain: d.mayContain,
  };
  const { error } = d.id
    ? await own.supabase.from("menu_items").update(row).eq("id", d.id).eq("vendor_id", own.kitchen.id)
    : await own.supabase.from("menu_items").insert({ ...row, vendor_id: own.kitchen.id });
  if (error) return FAILED;
  revalidatePath("/kitchen/menu");
  return { status: "success", message: d.id ? "Dish saved." : "Dish added." };
}

export async function removeDish(form: FormData) {
  const own = await ownKitchen();
  if ("error" in own) return;
  await own.supabase
    .from("menu_items")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", String(form.get("id")))
    .eq("vendor_id", own.kitchen.id);
  revalidatePath("/kitchen/menu");
}

/** Replaces the dishes served on one date. */
export async function saveDayMenu(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["dishes"]);
  const parsed = dayMenuSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error) };
  const own = await ownKitchen();
  if ("error" in own) return own.error!;
  const { date, dishes } = parsed.data;
  if (date < todayInVancouver()) return { status: "error", message: "That day has passed." };
  const { error: clearError } = await own.supabase
    .from("vendor_menu_days")
    .delete()
    .eq("vendor_id", own.kitchen.id)
    .eq("served_on", date);
  if (clearError) return FAILED;
  if (dishes.length > 0) {
    const { error } = await own.supabase
      .from("vendor_menu_days")
      .insert(dishes.map((id) => ({ vendor_id: own.kitchen.id, served_on: date, menu_item_id: id })));
    if (error) return FAILED;
  }
  revalidatePath("/kitchen/menu");
  return { status: "success", message: "Saved." };
}

export async function savePlan(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["styles"]) as Record<string, string | string[]>;
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const own = await ownKitchen();
  if ("error" in own) return own.error!;
  const d = parsed.data;
  const row = {
    kind: d.kind,
    name: d.name,
    what_is_in_a_meal: d.whatIsInAMeal,
    meals: d.meals,
    price_cents: d.price,
    styles: d.styles,
    protein_grams: d.proteinGrams,
  };
  const { error } = d.id
    ? await own.supabase.from("plans").update(row).eq("id", d.id).eq("vendor_id", own.kitchen.id)
    : await own.supabase.from("plans").insert({ ...row, vendor_id: own.kitchen.id });
  if (error) return FAILED;
  revalidatePath("/kitchen/plans");
  return { status: "success", message: d.id ? "Plan saved." : "Plan added." };
}

/** Pauses or resumes a plan (form field "active" = "true" or "false"), or hides it ("remove"). */
export async function updatePlanStatus(form: FormData) {
  const own = await ownKitchen();
  if ("error" in own) return;
  const id = String(form.get("id"));
  const change =
    form.get("remove") === "true"
      ? { deleted_at: new Date().toISOString(), active: false }
      : { active: form.get("active") === "true" };
  await own.supabase.from("plans").update(change).eq("id", id).eq("vendor_id", own.kitchen.id);
  revalidatePath("/kitchen/plans");
}

export async function saveDeliverySettings(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["cities"]);
  const parsed = parseDeliverySettings(raw);
  if (!parsed.success) return { status: "error", errors: parsed.errors, values: raw as FormState["values"] };
  const known = new Set((await serviceCities()).map((c) => c.value));
  if (parsed.data.cities.some((c) => !known.has(c))) {
    return {
      status: "error",
      errors: { cities: "Pick cities from the list." },
      values: raw as FormState["values"],
    };
  }
  const own = await ownKitchen();
  if ("error" in own) return own.error!;
  const { supabase, kitchen } = own;
  const d = parsed.data;

  const { error: vendorError } = await supabase
    .from("vendors")
    .update({ delivery_fee_cents: d.fee, min_order_cents: d.minimum, daily_capacity: d.capacity })
    .eq("id", kitchen.id);
  if (vendorError) return FAILED;

  // Cities and days are replaced as a set.
  const removeZones = await supabase
    .from("vendor_zones")
    .delete()
    .eq("vendor_id", kitchen.id)
    .not("city", "in", `(${d.cities.join(",")})`);
  const addZones = await supabase.from("vendor_zones").upsert(
    d.cities.map((city) => ({ vendor_id: kitchen.id, city })),
    { onConflict: "vendor_id,city", ignoreDuplicates: true },
  );
  const removeDays = await supabase
    .from("vendor_delivery_days")
    .delete()
    .eq("vendor_id", kitchen.id)
    .not("weekday", "in", `(${d.days.map((x) => x.weekday).join(",")})`);
  const saveDays = await supabase.from("vendor_delivery_days").upsert(
    d.days.map((x) => ({
      vendor_id: kitchen.id,
      weekday: x.weekday,
      window_start: x.start,
      window_end: x.end,
    })),
    { onConflict: "vendor_id,weekday" },
  );
  if (removeZones.error || addZones.error || removeDays.error || saveDays.error) return FAILED;

  revalidatePath("/kitchen/delivery");
  return { status: "success", message: "Delivery settings saved." };
}

export async function addClosedDate(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = closedDateSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  if (parsed.data.date < todayInVancouver()) {
    return { status: "error", errors: { date: "Pick today or a later date." }, values: raw };
  }
  const own = await ownKitchen();
  if ("error" in own) return own.error!;
  const { error } = await own.supabase
    .from("vendor_closed_dates")
    .upsert(
      { vendor_id: own.kitchen.id, closed_on: parsed.data.date, reason: parsed.data.reason },
      { onConflict: "vendor_id,closed_on", ignoreDuplicates: true },
    );
  if (error) return FAILED;
  // The database moved any meals booked that day to the end of their plans; tell those customers.
  const moved = await emailKitchenClosed(own.kitchen.id, parsed.data.date);
  revalidatePath("/kitchen/delivery");
  revalidatePath("/kitchen/orders");
  return {
    status: "success",
    message:
      moved === 0
        ? "Closed date added."
        : `Closed date added. ${moved} booked meal${moved === 1 ? " was" : "s were"} moved to the end of ${moved === 1 ? "its plan" : "their plans"}, and the customers were emailed.`,
  };
}

export async function removeClosedDate(form: FormData) {
  const own = await ownKitchen();
  if ("error" in own) return;
  await own.supabase
    .from("vendor_closed_dates")
    .delete()
    .eq("vendor_id", own.kitchen.id)
    .eq("closed_on", String(form.get("date")));
  revalidatePath("/kitchen/delivery");
}

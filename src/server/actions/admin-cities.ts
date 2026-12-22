"use server";

import { revalidatePath } from "next/cache";
import { cityOrderingSchema } from "@/lib/validation/cities";
import { formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";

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
  if (error) console.error("set_city_orders_open failed", error.code);
  revalidatePath("/admin/cities");
  revalidatePath("/kitchens");
}

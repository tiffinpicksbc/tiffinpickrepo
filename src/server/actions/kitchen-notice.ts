"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logError } from "@/lib/log";
import { formDataToObject } from "@/lib/validation/waitlist";
import { requireMyKitchen } from "@/server/kitchen/auth";

const schema = z.object({ weeks: z.enum(["1", "2"]) });

/** Owner: when a customer cancels, their meals this week (or this week and next) still come (set_cancel_notice()). */
export async function setCancelNotice(form: FormData): Promise<void> {
  const parsed = schema.safeParse(formDataToObject(form));
  if (!parsed.success) redirect("/kitchen/delivery");
  const { supabase, kitchen } = await requireMyKitchen();
  const { error } = await supabase.rpc("set_cancel_notice", {
    p_vendor: kitchen.id,
    p_weeks: Number(parsed.data.weeks),
  });
  if (error) logError("set_cancel_notice failed", { code: error.code });
  revalidatePath("/kitchen/delivery");
  redirect(`/kitchen/delivery?notice=${error ? "failed" : "saved"}`);
}

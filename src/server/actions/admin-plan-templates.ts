"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logError } from "@/lib/log";
import { planTemplateSchema } from "@/lib/validation/menu";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";

const FAILED: FormState = { status: "error", message: "That didn't save. Please try again." };

function refresh() {
  revalidatePath("/admin/plan-templates");
  revalidatePath("/kitchen/plans");
}

/** Adds or changes a plan template (save_plan_template() checks the admin and writes the audit entry). */
export async function savePlanTemplate(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = planTemplateSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return FAILED;
  const d = parsed.data;
  const { error } = await admin.supabase.rpc("save_plan_template", {
    p_id: d.id ?? undefined,
    p_name: d.name,
    p_kind: d.kind,
    p_meals: d.meals,
    p_what_is_in_a_meal: d.whatIsInAMeal,
    p_note: d.note,
    p_sort_order: d.sortOrder,
  });
  if (error?.code === "23505") {
    return { status: "error", errors: { name: "A template with this name already exists." }, values: raw };
  }
  if (error) {
    logError("save_plan_template failed", { code: error.code });
    return { ...FAILED, values: raw };
  }
  refresh();
  return {
    status: "success",
    message: d.id ? "Template saved." : "Template added. Kitchens can use it now.",
  };
}

const activeSchema = z.object({ id: z.uuid(), active: z.enum(["true", "false"]) });

/** Shows a template to kitchens again, or hides it. Plans kitchens already made from it don't change. */
export async function setPlanTemplateActive(form: FormData): Promise<void> {
  const parsed = activeSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_plan_template_active", {
    p_id: parsed.data.id,
    p_active: parsed.data.active === "true",
  });
  if (error) logError("set_plan_template_active failed", { code: error.code });
  refresh();
}

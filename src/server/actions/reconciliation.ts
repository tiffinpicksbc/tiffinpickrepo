"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";

const UUID = /^[0-9a-f-]{36}$/i;

/** Admin: mark a reconciliation finding checked, with what was found or done. */
export async function resolveFinding(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("findingId") ?? "");
  const note = String(form.get("note") ?? "").trim();
  const admin = await adminOrNull();
  if (!admin || !UUID.test(id)) return { status: "error", message: "Please sign in again." };
  const { error } = await admin.supabase.rpc("resolve_reconciliation_finding", {
    p_finding: id,
    p_note: note,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "P0002")
      return { status: "error", message: error.message, errors: { note: error.message } };
    logError("resolve_reconciliation_finding failed", { code: error.code, findingId: id });
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  revalidatePath("/admin/reconciliation");
  return { status: "success", message: "Marked as checked." };
}

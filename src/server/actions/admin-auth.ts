"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { site } from "@/lib/site";
import { email } from "@/lib/validation/fields";
import type { FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { createSessionClient } from "@/server/supabase/session";

export async function sendAdminMagicLink(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse({ email: form.get("email") });
  if (!parsed.success) {
    return { status: "error", errors: { email: "Please enter a valid email address." } };
  }
  if (!(await allowRequest("admin-login", 5, 900))) {
    return { status: "error", message: "Too many attempts. Please try again later." };
  }
  const supabase = await createSessionClient();
  // shouldCreateUser: false means unknown emails get no account and no email.
  await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${site.url}/auth/confirm?next=/admin` },
  });
  // Same reply either way, so this form cannot be used to discover admin emails.
  return { status: "success", values: { email: parsed.data.email } };
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

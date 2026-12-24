"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isResendTooSoon } from "@/lib/auth-errors";
import { safeAccountNext } from "@/lib/marketplace/orders";
import { site } from "@/lib/site";
import { email } from "@/lib/validation/fields";
import type { FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { createSessionClient } from "@/server/supabase/session";
import { logError } from "@/lib/log";

/** Emails a sign-in link to a customer, creating their account on first use. */
export async function sendCustomerMagicLink(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse({ email: form.get("email") });
  if (!parsed.success) {
    return { status: "error", errors: { email: "Please enter a valid email address." } };
  }
  if (!(await allowRequest("account-login", 5, 900))) {
    return { status: "error", message: "Too many attempts. Please try again in a few minutes." };
  }
  const next = safeAccountNext(form.get("next"));
  // "Already signed up? Log in" (founder, 2026-12-24) never makes a new account; it says to sign up instead.
  const loginOnly = form.get("mode") === "login";
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: !loginOnly,
      emailRedirectTo: `${site.url}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error && loginOnly && /signups? not allowed|user not found/i.test(error.message)) {
    return {
      status: "error",
      errors: { email: 'We don\'t have an account for this email yet. Choose "New here? Sign up" above.' },
      values: { email: parsed.data.email },
    };
  }
  if (error && !isResendTooSoon(error)) {
    logError("account magic link failed", { message: error.message });
    return { status: "error", message: "We could not send the email. Please try again in a few minutes." };
  }
  return { status: "success", values: { email: parsed.data.email } };
}

export async function signOutCustomer() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/account/login");
}

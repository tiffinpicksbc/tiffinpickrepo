"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { email } from "@/lib/validation/fields";
import type { FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { createSessionClient } from "@/server/supabase/session";

const schema = z.object({
  email,
  code: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6,10}$/, "Enter the code from the email.")),
});

/** Where a code sign-in may land: same-site paths in the area the form was for. */
function safeNext(raw: FormDataEntryValue | null): string {
  const next = typeof raw === "string" ? raw : "";
  return /^\/(account|kitchen|kitchens|admin|catering)(\/|\?|$)/.test(next) && !next.startsWith("//")
    ? next
    : "/account";
}

/** Signs in with the code from the sign-in email: the same email also has a link, either works once. */
export async function verifyEmailCode(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = schema.safeParse({ email: form.get("email"), code: form.get("code") ?? "" });
  if (!parsed.success) {
    return { status: "error", errors: { code: "Enter the code from the email." } };
  }
  if (!(await allowRequest("email-code", 10, 900))) {
    return { status: "error", message: "Too many attempts. Please try again in a few minutes." };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.code,
    type: "email",
  });
  if (error) {
    return {
      status: "error",
      errors: { code: "That code didn't work. Check it, or use the newest email (each code works once)." },
    };
  }
  redirect(safeNext(form.get("next")));
}

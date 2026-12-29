import "server-only";
import { exactEmailPattern } from "@/lib/email-match";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";

/**
 * The signed-in customer, for the waitlist form (founder, 2026-12-23: signing in and then typing your email again
 * is double work). Null when nobody is signed in. `entry` is their waitlist place, if they have one, read with the
 * service role for their own email only.
 */
export type WaitlistAccount = {
  email: string;
  entry: {
    city: string | null;
    town: string | null;
    campus: string | null;
    diets: string[];
    consentEmail: boolean;
  } | null;
};

export async function signedInEmail(): Promise<string | null> {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.email?.toLowerCase() ?? null;
}

export async function waitlistAccount(): Promise<WaitlistAccount | null> {
  const email = await signedInEmail();
  if (!email) return null;
  const { data } = await createServiceClient()
    .from("waitlist_students")
    .select("city, town, campus, diets, consent_email")
    .ilike("email", exactEmailPattern(email))
    .is("deleted_at", null)
    .maybeSingle();
  return {
    email,
    entry: data
      ? {
          city: data.city,
          town: data.town,
          campus: data.campus,
          diets: data.diets,
          consentEmail: data.consent_email,
        }
      : null,
  };
}

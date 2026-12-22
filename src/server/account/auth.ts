import "server-only";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/server/supabase/session";

/** The signed-in customer for My orders, or a redirect to sign in (and back to `next` afterwards). */
export async function requireCustomer(next = "/account") {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return { supabase, user };
}

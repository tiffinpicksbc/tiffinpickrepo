import "server-only";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/server/supabase/session";

/** The signed-in user (any role) for the kitchen portal, or a redirect to its sign-in page. */
export async function requireKitchenUser() {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/kitchen/login");
  return { supabase, user };
}

/** The signed-in user's kitchen (RLS shows only their own), or null if they have not created one. */
export async function myKitchen(
  supabase: Awaited<ReturnType<typeof requireKitchenUser>>["supabase"],
  userId: string,
) {
  const { data } = await supabase
    .from("vendors")
    .select("*")
    .eq("owner_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

/** Like requireKitchenUser plus the kitchen, for server actions: null instead of redirecting. */
export async function kitchenOrNull() {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const kitchen = await myKitchen(supabase, user.id);
  return { supabase, user, kitchen };
}

/** For the portal's inner pages: the signed-in owner's kitchen, or back to the portal to create one. */
export async function requireMyKitchen() {
  const { supabase, user } = await requireKitchenUser();
  const kitchen = await myKitchen(supabase, user.id);
  if (!kitchen) redirect("/kitchen");
  return { supabase, user, kitchen };
}

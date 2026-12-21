import "server-only";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/server/supabase/session";

/**
 * Returns a session client for a signed-in admin, or redirects to sign-in.
 * Data access still goes through RLS; this check only decides what to render.
 */
export async function requireAdmin() {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/admin/login?error=not-admin");

  return { supabase, user };
}

/** Like requireAdmin, for route handlers: returns null instead of redirecting. */
export async function adminOrNull() {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "admin" ? { supabase, user } : null;
}

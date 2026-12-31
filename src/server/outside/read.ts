import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import type { OutsideKitchen } from "@/lib/outside/kitchens";
import { serverEnv } from "@/server/env";
import { createSessionClient } from "@/server/supabase/session";

// Kitchens not on Tiffin Picks yet: public fields only, through outside_kitchen_list() / outside_kitchen(id).

const publicClient = () =>
  createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function outsideKitchens(): Promise<OutsideKitchen[]> {
  const { data, error } = await publicClient().rpc("outside_kitchen_list");
  if (error) {
    logError("outside_kitchen_list failed", { code: error.code });
    return [];
  }
  return data as unknown as OutsideKitchen[];
}

export async function outsideKitchen(id: string): Promise<OutsideKitchen | null> {
  const { data, error } = await publicClient().rpc("outside_kitchen", { p_id: id }).maybeSingle();
  if (error) logError("outside_kitchen failed", { code: error.code });
  return (data as unknown as OutsideKitchen | null) ?? null;
}

/** Whether the visitor is signed in, and which kitchens they saved or asked for (none when signed out). */
export async function myOutsideMarks(): Promise<{
  signedIn: boolean;
  marks: Map<string, { saved: boolean; requested: boolean }>;
}> {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { signedIn: false, marks: new Map() };
  const { data, error } = await supabase.rpc("my_outside_marks");
  if (error) logError("my_outside_marks failed", { code: error.code });
  return {
    signedIn: true,
    marks: new Map((data ?? []).map((m) => [m.kitchen_id, { saved: m.saved, requested: m.requested }])),
  };
}

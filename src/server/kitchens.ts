import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { kitchenPageSchema, type KitchenPage, type LiveKitchen } from "@/lib/marketplace/listing";
import { serverEnv } from "@/server/env";

// Public reads of listed kitchens. Uses the publishable key with no session, so it can only call the
// browse functions the database grants to everyone.

const publicClient = () =>
  createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function liveKitchens(): Promise<LiveKitchen[]> {
  const { data, error } = await publicClient().rpc("live_kitchens");
  if (error) {
    console.error("live_kitchens failed", error.code, error.message);
    return [];
  }
  return data as LiveKitchen[];
}

export async function liveKitchen(slug: string): Promise<KitchenPage | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 64) return null;
  const { data, error } = await publicClient().rpc("live_kitchen", { p_slug: slug });
  if (error) {
    console.error("live_kitchen failed", error.code, error.message);
    return null;
  }
  if (!data) return null;
  const parsed = kitchenPageSchema.safeParse(data);
  if (!parsed.success) {
    console.error("live_kitchen returned an unexpected shape", parsed.error.issues[0]);
    return null;
  }
  return parsed.data;
}

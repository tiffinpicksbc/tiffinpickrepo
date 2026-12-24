import "server-only";
import type { CreditRules } from "@/lib/marketplace/credits";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { kitchenPageSchema, type KitchenPage, type LiveKitchen } from "@/lib/marketplace/listing";
import { serverEnv } from "@/server/env";
import { logError } from "@/lib/log";
import { createSessionClient } from "@/server/supabase/session";

// Public reads of listed kitchens. Uses the publishable key with no session, so it can only call the
// browse functions the database grants to everyone.

const publicClient = () =>
  createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function liveKitchens(): Promise<LiveKitchen[]> {
  const { data, error } = await publicClient().rpc("live_kitchens");
  if (error) {
    logError("live_kitchens failed", { code: error.code, message: error.message });
    return [];
  }
  return data as LiveKitchen[];
}

/**
 * Test kitchens, for testers only (admins and their +tag email aliases). Reads the visitor's session, so call it
 * only where a signed-in page is fine; everyone else gets an empty list.
 */
export async function testKitchensForMe(): Promise<LiveKitchen[]> {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase.rpc("live_test_kitchens");
  if (error) {
    logError("live_test_kitchens failed", { code: error.code });
    return [];
  }
  return data as LiveKitchen[];
}

export type OrderRules = {
  change_cutoff_hours: number;
  catering_min_days_ahead: number;
  default_catering_cancel_hours: number;
  leaving_notice_days: number;
};

/** The order rules in force (admins change them at /admin/terms). Falls back to the launch values on error. */
export async function orderRules(): Promise<OrderRules> {
  const { data, error } = await publicClient().rpc("order_rules").maybeSingle();
  if (error || !data) {
    if (error) logError("order_rules failed", { code: error.code });
    return {
      change_cutoff_hours: 12,
      catering_min_days_ahead: 3,
      default_catering_cancel_hours: 24,
      leaving_notice_days: 7,
    };
  }
  return data;
}

/** Tiffin Picks credit rules (credit_rules(), anyone can call). Off if the lookup fails, so copy never promises one. */
export async function creditRules(): Promise<CreditRules> {
  const { data, error } = await publicClient().rpc("credit_rules").maybeSingle();
  if (error || !data) {
    if (error) logError("credit_rules failed", { code: error.code });
    return {
      launch_credit_cents: 0,
      credit_amount_cents: 0,
      credit_every_cents: 0,
      credit_min_order_cents: 0,
      credit_days: 60,
      referral_credit_cents: 0,
      referral_monthly_limit: 0,
    };
  }
  return data;
}

export async function liveKitchen(slug: string): Promise<KitchenPage | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 64) return null;
  const { data, error } = await publicClient().rpc("live_kitchen", { p_slug: slug });
  if (error) {
    logError("live_kitchen failed", { slug, code: error.code, message: error.message });
    return null;
  }
  if (!data) return null;
  const parsed = kitchenPageSchema.safeParse(data);
  if (!parsed.success) {
    logError("live_kitchen returned an unexpected shape", { slug, issue: parsed.error.issues[0] });
    return null;
  }
  return parsed.data;
}

/**
 * Cities where ordering is open (admins switch them at /admin/cities). If the lookup fails, no city is treated as
 * open: browse still works and only says ordering opens soon.
 */
export async function openCities(): Promise<string[]> {
  const { data, error } = await publicClient().rpc("open_cities");
  if (error) {
    logError("open_cities failed", { code: error.code, message: error.message });
    return [];
  }
  return data;
}

export type HomeDesign = "original" | "editorial";

/**
 * Which desktop home page is on (founder, 2026-12-24; admins switch it at /admin/site). Falls back to the original
 * if the lookup fails, so a database hiccup never shows a half-set page.
 */
export async function homeDesign(): Promise<HomeDesign> {
  const { data, error } = await publicClient().rpc("home_design");
  if (error) {
    logError("home_design failed", { code: error.code });
    return "original";
  }
  return data === "editorial" ? "editorial" : "original";
}

/** How many tiffin services we found that deliver to a city and are inviting (names are never public); 0 on error. */
export async function prospectCount(city: string): Promise<number> {
  const { data, error } = await publicClient().rpc("prospect_city_counts");
  if (error) {
    logError("prospect_city_counts failed", { code: error.code });
    return 0;
  }
  return data.find((r) => r.city === city)?.services ?? 0;
}

export type KitchenReview = {
  taste: number;
  portion: number;
  on_time: number;
  comment: string | null;
  city: string;
  created_at: string;
};

/** A listed kitchen's visible reviews, newest first (no customer names). A failed lookup shows none. */
export async function kitchenReviews(slug: string): Promise<KitchenReview[]> {
  const { data, error } = await publicClient().rpc("kitchen_reviews", { p_slug: slug });
  if (error) {
    logError("kitchen_reviews failed", { code: error.code });
    return [];
  }
  return data;
}

/** Tiffy's one-line summary of a listed kitchen's reviews, if the daily job made one. A failed lookup shows none. */
export async function kitchenReviewSummary(
  slug: string,
): Promise<{ summary: string; review_count: number } | null> {
  const { data, error } = await publicClient().rpc("kitchen_review_summary", { p_slug: slug });
  if (error) {
    logError("kitchen_review_summary failed", { code: error.code });
    return null;
  }
  return data[0] ?? null;
}

/** Review counts and averages of listed kitchens, by slug. A failed lookup shows no ratings. */
export async function kitchenRatings(): Promise<Map<string, { overall: number; reviews: number }>> {
  const { data, error } = await publicClient().rpc("kitchen_ratings");
  if (error) {
    logError("kitchen_ratings failed", { code: error.code });
    return new Map();
  }
  return new Map(data.map((r) => [r.slug, { overall: Number(r.overall), reviews: r.reviews }]));
}

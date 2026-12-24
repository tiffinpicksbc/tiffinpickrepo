import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import { MONTHLY_SEARCH_LIMIT, type SearchResult } from "@/lib/prospects/discover";

/** Brave Search API, shared by Find more for kitchens (prospects) and for customer communities. */
const ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

export async function braveSearch(query: string, key: string): Promise<SearchResult[] | null> {
  try {
    const url = new URL(ENDPOINT);
    url.search = new URLSearchParams({
      q: query,
      country: "CA",
      count: "20",
      safesearch: "moderate",
    }).toString();
    const response = await fetch(url, {
      headers: { accept: "application/json", "X-Subscription-Token": key },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      logError("web search failed", { status: response.status });
      return null;
    }
    const body = (await response.json()) as { web?: { results?: SearchResult[] } };
    return body.web?.results ?? [];
  } catch (error) {
    logError("web search failed", { error });
    return null;
  }
}

/** The API allows about one search a second on the smallest plan. */
export const searchPause = () => new Promise((resolve) => setTimeout(resolve, 1100));

/**
 * Whether `planned` more searches fit in this month's free allowance (MONTHLY_SEARCH_LIMIT, shared by both finders),
 * so Find more never costs money.
 */
export async function searchesLeft(supabase: SupabaseClient<Database>, planned: number): Promise<boolean> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [{ count: prospectCities }, { data: community }] = await Promise.all([
    supabase
      .from("prospect_searches")
      .select("id", { count: "exact", head: true })
      .gte("searched_at", monthStart),
    supabase.from("community_searches").select("searches").gte("searched_at", monthStart),
  ]);
  // Each prospect city searched uses two searches.
  const used = (prospectCities ?? 0) * 2 + (community ?? []).reduce((n, r) => n + r.searches, 0);
  return used + planned <= MONTHLY_SEARCH_LIMIT;
}

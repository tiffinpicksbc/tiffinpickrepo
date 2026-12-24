import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  communityFromResult,
  communityQueries,
  type FoundCommunity,
  nextPlaces,
  PLACES_PER_RUN,
} from "@/lib/communities/discover";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import type { SearchResult } from "@/lib/prospects/discover";
import { serverEnv } from "@/server/env";
import { braveSearch, searchesLeft, searchPause } from "@/server/search/brave";

/**
 * "Find more" on /admin/communities: searches the web for groups at the next few campuses and adds the Facebook
 * groups, student clubs and campus pages it finds (add_found_communities(), audited). Pages aren't opened: the
 * result's title and link are enough, and the admin reviews each one before contacting it.
 */
export type FindCommunitiesResult =
  | { ok: true; places: string[]; results: number; added: number }
  | { ok: false; reason: "not_configured" | "search_failed" | "monthly_limit" };

export async function findMoreCommunities(
  supabase: SupabaseClient<Database>,
): Promise<FindCommunitiesResult> {
  const key = serverEnv.braveSearchApiKey();
  if (!key) return { ok: false, reason: "not_configured" };
  const perPlace = communityQueries("x").length;
  if (!(await searchesLeft(supabase, PLACES_PER_RUN * perPlace)))
    return { ok: false, reason: "monthly_limit" };

  const { data: searches } = await supabase
    .from("community_searches")
    .select("place, searched_at")
    .order("searched_at", { ascending: false });
  const last = new Map<string, string>();
  for (const s of searches ?? []) if (!last.has(s.place)) last.set(s.place, s.searched_at);

  const places = nextPlaces(last);
  let results = 0;
  let added = 0;
  for (const place of places) {
    const found: SearchResult[] = [];
    for (const query of communityQueries(place.label)) {
      const page = await braveSearch(query, key);
      if (!page) return { ok: false, reason: "search_failed" };
      found.push(...page);
      await searchPause();
    }
    results += found.length;
    const communities = found.flatMap((r): FoundCommunity[] => {
      const c = communityFromResult(r, place);
      return c ? [c] : [];
    });
    const { data, error } = await supabase.rpc("add_found_communities", {
      p_place: place.label,
      p_searches: perPlace,
      p_results: found.length,
      p_found: communities,
    });
    if (error) logError("add_found_communities failed", { code: error.code });
    added += data ?? 0;
  }
  return { ok: true, places: places.map((p) => p.label), results, added };
}

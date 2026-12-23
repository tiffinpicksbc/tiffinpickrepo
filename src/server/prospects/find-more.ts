import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import {
  candidateUrls,
  CITIES_PER_RUN,
  type FoundProspect,
  MONTHLY_SEARCH_LIMIT,
  nextCities,
  PAGES_PER_RUN,
  prospectFromPage,
  searchQueries,
  type SearchResult,
} from "@/lib/prospects/discover";
import { serviceCities } from "@/server/cities";
import { serverEnv } from "@/server/env";
import { fetchPage } from "@/server/prospects/fetch-page";

/**
 * "Find more" on /admin/prospects: searches the web for the next few cities, opens each new business website it
 * finds and adds those that are tiffin pages in BC (add_found_prospects(), audited). Small batches keep each press
 * within the Worker's limits; press again for the next cities.
 */

export type FindMoreResult =
  | { ok: true; cities: string[]; results: number; checked: number; added: number }
  | { ok: false; reason: "not_configured" | "search_failed" | "monthly_limit" };

const ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

async function search(query: string, key: string): Promise<SearchResult[] | null> {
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
      logError("prospect search failed", { status: response.status });
      return null;
    }
    const body = (await response.json()) as { web?: { results?: SearchResult[] } };
    return body.web?.results ?? [];
  } catch (error) {
    logError("prospect search failed", { error });
    return null;
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function findMoreProspects(supabase: SupabaseClient<Database>): Promise<FindMoreResult> {
  const key = serverEnv.braveSearchApiKey();
  if (!key) return { ok: false, reason: "not_configured" };

  const [cities, { data: searches }, { data: known }] = await Promise.all([
    serviceCities(),
    supabase.from("prospect_searches").select("city, searched_at").order("searched_at", { ascending: false }),
    supabase.from("kitchen_prospects").select("website_host"),
  ]);
  // Two searches per city searched; stop for the month before the free credit could run out.
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const thisMonth = (searches ?? []).filter((s) => s.searched_at >= monthStart).length * 2;
  if (thisMonth + CITIES_PER_RUN * 2 > MONTHLY_SEARCH_LIMIT) return { ok: false, reason: "monthly_limit" };
  const last = new Map<string, string>();
  for (const s of searches ?? []) if (!last.has(s.city)) last.set(s.city, s.searched_at);
  const knownHosts = new Set((known ?? []).flatMap((k) => (k.website_host ? [k.website_host] : [])));
  const picked = nextCities(
    cities.map((c) => c.value),
    last,
  );
  const label = new Map(cities.map((c) => [c.value, c.short]));

  let results = 0;
  let checked = 0;
  let added = 0;
  for (const city of picked) {
    const found: SearchResult[] = [];
    for (const query of searchQueries(label.get(city) ?? city)) {
      const page = await search(query, key);
      if (!page) return { ok: false, reason: "search_failed" };
      found.push(...page);
      await pause(1100); // the API allows about one search a second on the smallest plan
    }
    results += found.length;
    const urls = candidateUrls(found, knownHosts).slice(0, Math.max(0, PAGES_PER_RUN - checked));
    checked += urls.length;
    const pages = await Promise.all(urls.map((url) => fetchPage(url, 8_000)));
    const prospects: FoundProspect[] = [];
    pages.forEach((html, i) => {
      knownHosts.add(urls[i].hostname.replace(/^www\./, ""));
      const prospect = typeof html === "string" ? prospectFromPage(html, urls[i]) : null;
      if (prospect) prospects.push(prospect);
    });
    const { data, error } = await supabase.rpc("add_found_prospects", {
      p_city: city,
      p_results: found.length,
      p_found: prospects,
    });
    if (error) logError("add_found_prospects failed", { code: error.code });
    added += data ?? 0;
  }
  return { ok: true, cities: picked.map((c) => label.get(c) ?? c), results, checked, added };
}

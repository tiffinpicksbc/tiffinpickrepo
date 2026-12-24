import { CAMPUSES } from "@/lib/constants/campuses";
import type { SearchResult } from "@/lib/prospects/discover";

/**
 * Finding customers (founder, 2026-12-23), the pure parts: where students and other customers gather (student
 * groups, Facebook groups, housing groups, campus pages), for the founder to contact or post in personally. Groups
 * only, never individual people (privacy law and CASL). Unit-tested.
 */

export const COMMUNITY_KINDS = [
  { value: "student_group", label: "Student group or club" },
  { value: "facebook_group", label: "Facebook group" },
  { value: "housing_group", label: "Housing or roommates group" },
  { value: "campus_page", label: "Campus page or forum" },
  { value: "community_org", label: "Community organisation" },
  { value: "other", label: "Other" },
] as const;
export type CommunityKind = (typeof COMMUNITY_KINDS)[number]["value"];

export const COMMUNITY_STATUSES = [
  { value: "to_contact", label: "To contact" },
  { value: "contacted", label: "Contacted" },
  { value: "posted", label: "Posted there" },
  { value: "declined", label: "Said no" },
  { value: "not_a_fit", label: "Not a fit" },
] as const;

/** One place to search: a campus (and its city). */
export type SearchPlace = { key: string; label: string; city: string };
export const SEARCH_PLACES: readonly SearchPlace[] = CAMPUSES.filter((c) => c.value !== "other").map((c) => ({
  key: c.value,
  label: c.label,
  city: c.city,
}));

export function communityQueries(place: string): string[] {
  return [`${place} Indian students association`, `${place} international students Facebook group`];
}
export const PLACES_PER_RUN = 3;

/** Searches to open in the admin's own browser, free (Google). */
export function communitySearchLinks(place: string): { query: string; href: string }[] {
  return [...communityQueries(place), `${place} students housing roommates group`].map((query) => ({
    query,
    href: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
  }));
}

const RELEVANT =
  /\b(indian|india|punjabi|gujarati|desi|south asian|hindi|hindu|sikh|tamil|telugu|bengali|marathi|malayali|kannada|nepali|international students?)\b/i;
const HOUSING = /\b(room|rooms|rent|rental|housing|accommodation|roommates?|sublet)\b/i;
// Campus and student-society websites in our area.
const CAMPUS_HOST =
  /(^|\.)(ubc|sfu|bcit|langara|vcc|ecuad|ucanwest|fdu|columbiacollege|alexandercollege|capilanou|douglascollege|coquitlamcollege|kpu|twu|ufv|ams|sfss|kusa|dsu)\.(ca|edu)$/;

export type FoundCommunity = {
  name: string;
  kind: CommunityKind;
  link: string;
  city: string;
  campus: string;
};

/** "UBC Indian Students' Association | Facebook" → "UBC Indian Students' Association". */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[|·•–-]\s*(facebook|instagram|reddit|linktree)\b.*$/i, "")
    .replace(/\s*\(@[\w.]+\).*$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** A search result that points at a group, club or campus page about our customers; null for anything else. */
export function communityFromResult(r: SearchResult, place: SearchPlace): FoundCommunity | null {
  let url: URL;
  try {
    url = new URL(r.url);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const text = `${r.title ?? ""} ${r.description ?? ""}`;
  const name = cleanTitle(r.title ?? "");
  if (!name || !RELEVANT.test(text)) return null;
  const path = url.pathname.split("/").filter(Boolean);
  let kind: CommunityKind | null = null;
  if (host === "facebook.com" && path[0] === "groups" && path[1])
    kind = HOUSING.test(text) ? "housing_group" : "facebook_group";
  else if (
    host === "instagram.com" &&
    path.length === 1 &&
    !["p", "reel", "reels", "explore"].includes(path[0])
  )
    kind = "student_group";
  else if (host === "reddit.com" && path[0] === "r" && path[1]) kind = "campus_page";
  else if (CAMPUS_HOST.test(host)) kind = "student_group";
  if (!kind) return null;
  const link = `https://${host}/${path.slice(0, kind === "facebook_group" || kind === "housing_group" || kind === "campus_page" ? 2 : path.length).join("/")}`;
  return { name, kind, link, city: place.city, campus: place.label };
}

/** The places to search next: never searched first, then searched longest ago. */
export function nextPlaces(lastSearched: ReadonlyMap<string, string>, count = PLACES_PER_RUN): SearchPlace[] {
  return [...SEARCH_PLACES]
    .sort((a, b) => (lastSearched.get(a.label) ?? "").localeCompare(lastSearched.get(b.label) ?? ""))
    .slice(0, count);
}

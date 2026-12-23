import { extractProspect, pageText, readableWebsite } from "@/lib/prospects/extract";

/**
 * "Find more" on /admin/prospects, the pure parts: what to search for, which results are worth opening, and what a
 * page says about the business. It does what we did by hand: search the web, skip directories and social media,
 * open each business's own website and keep it only if the page is about tiffin. Unit-tested.
 */

/** Searches run for one city. */
export function searchQueries(city: string): string[] {
  return [`tiffin service ${city} BC`, `${city} BC Indian restaurant tiffin meal plan`];
}

/** How many cities one press of "Find more" searches, and how many websites it opens at most. */
export const CITIES_PER_RUN = 3;
export const PAGES_PER_RUN = 18;

// Directories, review sites, delivery apps, social media and big sites: not a business's own website.
const SKIP_HOST =
  /(^|\.)(yelp|tripadvisor|facebook|instagram|tiktok|youtube|reddit|twitter|x|linkedin|pinterest|doordash|ubereats|skipthedishes|fantuan|google|wikipedia|sulekha|indianbusinesscanada|yellowpages|canada411|zomato|restaurantguru|opentable|kijiji|craigslist|tumblr|medium|blogspot|wordpress|amazon|ca\.indeed|indeed|glassdoor|lunchboxcanada|about|solo|linktr)\.(com|ca|net|org|app|ee|to|me)$/;

// Free site builders' default hosts are mostly copied SEO pages, not a kitchen's own site.
const SKIP_SUFFIX = /\.(web\.app|firebaseapp\.com|vercel\.app|netlify\.app|tumblr\.com)$/;

export type SearchResult = { url: string; title?: string; description?: string };

/** The page a search result points to, if it may be a business's own website: its home page, once per host. */
export function candidateUrls(results: SearchResult[], knownHosts: ReadonlySet<string>): URL[] {
  const out = new Map<string, URL>();
  for (const r of results) {
    const url = readableWebsite(r.url);
    if (!url) continue;
    const host = hostOf(url);
    if (SKIP_HOST.test(host) || SKIP_SUFFIX.test(host) || knownHosts.has(host) || out.has(host)) continue;
    out.set(host, url);
  }
  return [...out.values()];
}

/** "www.desiswaad.ca" → "desiswaad.ca", matching kitchen_prospects.website_host. */
export function hostOf(url: URL | string): string {
  const host = (typeof url === "string" ? new URL(url) : url).hostname.toLowerCase();
  return host.replace(/^www\./, "");
}

export type FoundProspect = {
  name: string;
  kind: "tiffin_service" | "restaurant";
  website: string;
  source_url: string;
  serves: string[];
  phone?: string;
  email?: string;
};

const meta = (html: string, property: string) =>
  html.match(
    new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']{2,120})["']`, "i"),
  )?.[1] ??
  html.match(
    new RegExp(`<meta[^>]+content=["']([^"']{2,120})["'][^>]*(?:property|name)=["']${property}["']`, "i"),
  )?.[1];

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;|&#8217;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

/** The business's name: its og:site_name, else the first part of the page title ("Desi Swaad — Home-Cooked…"). */
export function businessName(html: string, url: URL): string {
  const site = meta(html, "og:site_name");
  if (site) return decode(site);
  const title = html.match(/<title[^>]*>([^<]{2,200})<\/title>/i)?.[1];
  const first = title ? decode(title).split(/\s+[|–—:-]\s+/)[0] : "";
  if (first.length >= 2 && first.length <= 60) return first;
  return hostOf(url);
}

/**
 * What a website says about the business, or null if it isn't a tiffin page: it must mention tiffin, and BC
 * (a BC phone number or one of our cities), so services elsewhere in Canada are left out.
 */
export function prospectFromPage(html: string, url: URL): FoundProspect | null {
  const text = pageText(html);
  if (!/\btiffins?\b/i.test(text)) return null;
  const found = extractProspect(html);
  if (!found.phone && found.serves.length === 0) return null;
  const name = businessName(html, url);
  const restaurant = /\brestaurant\b|\bdine[- ]in\b|\blounge\b/i.test(
    `${name} ${meta(html, "og:title") ?? ""}`,
  );
  return {
    name,
    kind: restaurant ? "restaurant" : "tiffin_service",
    website: `${url.protocol}//${url.host}/`,
    source_url: url.toString(),
    serves: found.serves,
    ...(found.phone ? { phone: found.phone } : {}),
    ...(found.email ? { email: found.email } : {}),
  };
}

/** The cities to search next: never searched first, then searched longest ago. */
export function nextCities(
  cities: readonly string[],
  lastSearched: ReadonlyMap<string, string>,
  count = CITIES_PER_RUN,
): string[] {
  return [...cities]
    .sort((a, b) => (lastSearched.get(a) ?? "").localeCompare(lastSearched.get(b) ?? ""))
    .slice(0, count);
}

/** Searches to open in the admin's own browser, free: the same queries Find more uses, on Google. */
export function browserSearchLinks(city: string): { query: string; href: string }[] {
  return searchQueries(city).map((query) => ({
    query,
    href: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
  }));
}

/** "https://www.instagram.com/desi.tiffin/?hl=en" → "desi.tiffin"; null for anything else. */
export function instagramHandle(link: string): string | null {
  try {
    const u = new URL(link);
    if (!/(^|\.)instagram\.com$/.test(u.hostname)) return null;
    const handle = u.pathname.split("/").filter(Boolean)[0];
    return handle &&
      /^[A-Za-z0-9._]{1,30}$/.test(handle) &&
      !["p", "reel", "reels", "explore"].includes(handle)
      ? handle
      : null;
  } catch {
    return null;
  }
}

/**
 * Searches Find more may run in a month: well inside the Brave Search API's free monthly credit (about 1,000
 * searches), so it never costs money. Each city searched uses two.
 */
export const MONTHLY_SEARCH_LIMIT = 400;

import { CITIES, cityAreas } from "@/lib/constants/cities";

/**
 * Reads a provider's own web page for "Check for updates" on /admin/prospects: the BC phone numbers, email
 * addresses and service cities it mentions. Pure, so it is unit-tested; the server only fetches the page.
 * Results are suggestions for an admin to review, never applied on their own.
 */
export type ProspectFound = {
  title?: string;
  phone?: string;
  phones: string[];
  email?: string;
  emails: string[];
  serves: string[];
};

const BC_AREA_CODES = new Set(["604", "778", "236", "672", "250"]);

/** City values with the names a page might use for them: the label, its neighbourhoods and common short forms. */
const CITY_NAMES: [string, string[]][] = CITIES.map((c) => {
  const base = c.label.replace(/\s*\(.*$/, "").replace(/\s*\/.*$/, "");
  const extra: Record<string, string[]> = {
    new_westminster: ["New West"],
    ubc_uel: ["UBC"],
    kent: ["Agassiz"],
    delta: ["North Delta", "Ladner"],
    north_vancouver_city: ["North Van"],
    north_vancouver_district: ["North Van"],
  };
  return [c.value, [base, ...cityAreas(c.value), ...(extra[c.value] ?? [])]];
});

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Visible text of an HTML page: no scripts, styles or tags, entities for spaces and ampersands decoded. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatPhone(digits: string): string {
  const d = digits.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

function phonesIn(html: string, text: string): string[] {
  const found: string[] = [];
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) found.push(m[1]);
  for (const m of text.matchAll(/(?:\+?1[\s.-]?)?\(?\b([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/g))
    found.push(m[0]);
  const out = new Set<string>();
  for (const raw of found) {
    const d = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (d.length === 10 && BC_AREA_CODES.has(d.slice(0, 3))) out.add(formatPhone(d));
  }
  return [...out];
}

function emailsIn(html: string, text: string): string[] {
  const found: string[] = [];
  for (const m of html.matchAll(/href=["']mailto:([^"'?]+)/gi)) found.push(decodeURIComponent(m[1]));
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) found.push(m[0]);
  const out = new Set<string>();
  for (const e of found) {
    const email = e.trim().toLowerCase();
    // leave out website builders' and error trackers' addresses, and image names like logo@2x.png
    if (/@(sentry|wixpress|example)\.|\.(png|jpe?g|webp|gif|svg)$/.test(email)) continue;
    out.add(email);
  }
  return [...out];
}

export function citiesIn(text: string): string[] {
  return CITY_NAMES.filter(([, names]) =>
    names.some((n) => new RegExp(`(^|[^\\w])${escape(n)}(?![\\w])`, "i").test(text)),
  )
    .map(([value]) => value)
    .sort();
}

export function extractProspect(html: string): ProspectFound {
  const text = pageText(html);
  const title = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim();
  const phones = phonesIn(html, text);
  const emails = emailsIn(html, text);
  return {
    ...(title ? { title } : {}),
    ...(phones[0] ? { phone: phones[0] } : {}),
    phones,
    ...(emails[0] ? { email: emails[0] } : {}),
    emails,
    serves: citiesIn(text),
  };
}

/** Pages we can't read automatically: social networks and delivery apps block it, so admins check them by hand. */
export function readableWebsite(url: string | null): URL | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    // no addresses or internal names, only ordinary public host names
    if (/^[\d.]+$/.test(host) || host.includes(":") || !host.includes(".") || host.endsWith(".local"))
      return null;
    if (/(^|\.)(instagram|facebook|tiktok|doordash|ubereats|skipthedishes|yelp)\.com$/.test(host))
      return null;
    return u;
  } catch {
    return null;
  }
}

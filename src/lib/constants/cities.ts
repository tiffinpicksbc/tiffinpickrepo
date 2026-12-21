// Where Tiffin Picks operates: every Metro Vancouver member jurisdiction (21 municipalities, Electoral
// Area A and Tsawwassen First Nation) plus the Fraser Valley. Labels name well-known neighbourhoods so
// people who say "Langley" or "North Van" can find the right one.
// The database checks `city` against these values (supabase/migrations) — change both together.

export const CITIES = [
  { value: "vancouver", label: "Vancouver", region: "metro_vancouver" },
  { value: "burnaby", label: "Burnaby", region: "metro_vancouver" },
  {
    value: "surrey",
    label: "Surrey (incl. Cloverdale, Newton, Fleetwood)",
    short: "Surrey",
    region: "metro_vancouver",
  },
  { value: "richmond", label: "Richmond", region: "metro_vancouver" },
  { value: "coquitlam", label: "Coquitlam", region: "metro_vancouver" },
  { value: "port_coquitlam", label: "Port Coquitlam", region: "metro_vancouver" },
  { value: "port_moody", label: "Port Moody", region: "metro_vancouver" },
  { value: "new_westminster", label: "New Westminster", region: "metro_vancouver" },
  {
    value: "delta",
    label: "Delta (Ladner, Tsawwassen, North Delta)",
    short: "Delta",
    region: "metro_vancouver",
  },
  {
    value: "north_vancouver_city",
    label: "North Vancouver (City)",
    short: "North Vancouver (City)",
    region: "metro_vancouver",
  },
  {
    value: "north_vancouver_district",
    label: "North Vancouver (District: Lynn Valley, Deep Cove)",
    short: "North Vancouver (District)",
    region: "metro_vancouver",
  },
  { value: "west_vancouver", label: "West Vancouver", region: "metro_vancouver" },
  { value: "langley_city", label: "Langley (City)", short: "Langley (City)", region: "metro_vancouver" },
  {
    value: "langley_township",
    label: "Langley (Township: Willoughby, Walnut Grove, Aldergrove)",
    short: "Langley (Township)",
    region: "metro_vancouver",
  },
  { value: "maple_ridge", label: "Maple Ridge", region: "metro_vancouver" },
  { value: "pitt_meadows", label: "Pitt Meadows", region: "metro_vancouver" },
  { value: "white_rock", label: "White Rock", region: "metro_vancouver" },
  {
    value: "ubc_uel",
    label: "UBC / University Endowment Lands",
    short: "UBC / UEL",
    region: "metro_vancouver",
  },
  { value: "tsawwassen_first_nation", label: "Tsawwassen First Nation", region: "metro_vancouver" },
  { value: "bowen_island", label: "Bowen Island", region: "metro_vancouver" },
  { value: "anmore", label: "Anmore", region: "metro_vancouver" },
  { value: "belcarra", label: "Belcarra", region: "metro_vancouver" },
  { value: "lions_bay", label: "Lions Bay", region: "metro_vancouver" },
  { value: "abbotsford", label: "Abbotsford", region: "fraser_valley" },
  { value: "chilliwack", label: "Chilliwack", region: "fraser_valley" },
  { value: "mission", label: "Mission", region: "fraser_valley" },
  { value: "hope", label: "Hope", region: "fraser_valley" },
  { value: "kent", label: "Kent (Agassiz)", short: "Agassiz", region: "fraser_valley" },
  { value: "harrison_hot_springs", label: "Harrison Hot Springs", region: "fraser_valley" },
] as const;

export type City = (typeof CITIES)[number]["value"];

export const REGIONS = [
  { value: "metro_vancouver", label: "Metro Vancouver" },
  { value: "fraser_valley", label: "Fraser Valley" },
] as const;

/** Short label for tight spaces such as cards: "Delta" instead of "Delta (Ladner, …)". */
export function shortCityLabel(value: string): string {
  const city = CITIES.find((c) => c.value === value);
  if (!city) return value;
  return "short" in city ? city.short : city.label;
}

/** URL slug for a city page: `north_vancouver_city` → `north-vancouver-city`. */
export const citySlug = (value: City) => value.replaceAll("_", "-");

/** The city for a URL slug, or undefined. */
export const cityFromSlug = (slug: string) => CITIES.find((c) => citySlug(c.value) === slug);

/** Neighbourhoods named in a city's label: "Surrey (incl. Cloverdale, Newton, Fleetwood)" → the three. */
export function cityAreas(value: City): string[] {
  const inside = CITIES.find((c) => c.value === value)?.label.match(/\(([^)]+)\)/)?.[1];
  if (!inside || !inside.includes(",")) return [];
  return inside
    .replace(/^(incl\.|District:|Township:)\s*/, "")
    .split(",")
    .map((a) => a.trim());
}

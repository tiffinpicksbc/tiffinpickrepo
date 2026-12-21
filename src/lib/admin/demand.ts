import { CAMPUSES } from "@/lib/constants/campuses";

export type PrefixCount = { postal_prefix: string; students: number };
export type CampusCount = { campus: string; students: number };

const cityOfCampus = new Map<string, string | null>(CAMPUSES.map((c) => [c.value, c.city]));

/** "V3W" or "V3" style postal prefixes; anything else is treated as a city name. */
const isPostalArea = (area: string) => /^[A-Z][0-9][A-Z]?$/i.test(area.trim());

/**
 * Estimates how many waitlisted students fall inside a vendor's delivery areas.
 * Postal prefixes match students by postal prefix; city names match students by
 * the city of their chosen campus. A student who gave both may be counted twice,
 * so treat the result as an indicator, not an exact figure.
 */
export function studentsInAreas(
  areas: readonly string[],
  byPrefix: PrefixCount[],
  byCampus: CampusCount[],
): number {
  const prefixes = areas.filter(isPostalArea).map((a) => a.trim().toUpperCase());
  const cities = new Set(areas.filter((a) => !isPostalArea(a)).map((a) => a.trim().toLowerCase()));

  const fromPrefixes = byPrefix
    .filter((p) => prefixes.some((area) => p.postal_prefix.startsWith(area)))
    .reduce((sum, p) => sum + p.students, 0);

  const fromCampuses = byCampus
    .filter((c) => cities.has((cityOfCampus.get(c.campus) ?? "").toLowerCase()))
    .reduce((sum, c) => sum + c.students, 0);

  return fromPrefixes + fromCampuses;
}

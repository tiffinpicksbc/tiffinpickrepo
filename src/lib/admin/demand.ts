import { CITIES } from "@/lib/constants/cities";

type CityCount = { city: string; students: number };

const cityValues = new Set<string>(CITIES.map((c) => c.value));
const valueForLabel = new Map<string, string>(
  CITIES.flatMap((c) => [
    [c.label.toLowerCase(), c.value],
    ["short" in c ? c.short.toLowerCase() : c.label.toLowerCase(), c.value],
  ]),
);

/** A delivery area as a city value. Older sign-ups typed city names, so labels are accepted too. */
export function toCityValue(area: string): string | undefined {
  const a = area.trim();
  if (cityValues.has(a)) return a;
  return valueForLabel.get(a.toLowerCase());
}

/** How many waitlisted customers live in the cities a kitchen delivers to. */
export function customersInAreas(areas: readonly string[], byCity: readonly CityCount[]): number {
  const cities = new Set(areas.map(toCityValue).filter(Boolean));
  return byCity.filter((c) => cities.has(c.city)).reduce((sum, c) => sum + c.students, 0);
}

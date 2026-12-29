// City search (founder, 2026-12-29): a customer types their town or neighbourhood, and we work out the city we serve
// that it belongs to, from our own city list first and then the place list (places.ts). Pure, so the browser (to fill
// the city as they type) and the server (to decide what is saved, also without JavaScript) agree.

import type { CityOption } from "@/lib/constants/cities";
import { PLACES, type Place } from "./places";

/** The city dropdown's "Somewhere else" choice: a town outside the cities we serve. */
export const OUTSIDE_CITY = "other";

/** For matching only: no accents, case, punctuation or extra spaces ("Leq'á:mel" → "leq a mel"). */
export const placeKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A town as typed, tidied for saving: single spaces, at most 60 characters. */
export const cleanTown = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);

const byKey = new Map(PLACES.map((p) => [placeKey(p.name), p]));

/** The place on our list with this name, if any. */
export const findPlace = (name: string): Place | undefined => byKey.get(placeKey(name));

/** Our city with this name (its full label or short name), if any. */
export const findCity = (name: string, cities: readonly CityOption[]) => {
  const key = placeKey(name);
  return key ? cities.find((c) => placeKey(c.short) === key || placeKey(c.label) === key) : undefined;
};

export type TownMatch = { city: string | null; town: string | null; place: Place | null };

/**
 * What a typed town means: one of our cities (by name), a place on our list (its city, or null for a place that is
 * not part of a city we list), or nothing we know. A place's city counts only while it is still on the city list.
 */
export function matchTown(typed: string, cities: readonly CityOption[]): TownMatch | undefined {
  const city = findCity(typed, cities);
  if (city) return { city: city.value, town: null, place: null };
  const place = findPlace(typed);
  if (!place) return undefined;
  const served = place.city && cities.some((c) => c.value === place.city) ? place.city : null;
  return { city: served, town: place.name, place };
}

export type Where =
  | { ok: true; city: string | null; town: string | null }
  | { ok: false; field: "city" | "town"; message: string };

/**
 * The city and town to save from the sign-up form. A city picked in the dropdown wins (the town is kept as typed);
 * otherwise the town decides; "Somewhere else" keeps the town with no city.
 */
export function resolveWhere(input: { city?: string; town?: string }, cities: readonly CityOption[]): Where {
  const town = cleanTown(input.town ?? "");
  const picked = input.city && cities.find((c) => c.value === input.city);
  if (picked) return { ok: true, city: picked.value, town: town || null };
  if (town) {
    const match = matchTown(town, cities);
    if (match) return { ok: true, city: match.city, town: match.town };
    if (input.city === OUTSIDE_CITY) {
      if (town.length < 2) return { ok: false, field: "town", message: "Type the name of your town." };
      return { ok: true, city: null, town };
    }
    return {
      ok: false,
      field: "city",
      message: `We don't know "${town}". Choose your city, or pick "Somewhere else".`,
    };
  }
  if (input.city === OUTSIDE_CITY) {
    return { ok: false, field: "town", message: "Type the name of your town." };
  }
  return { ok: false, field: "city", message: "Please choose your city." };
}

/** Every name the town box suggests: our cities' names, then the places on our list, without repeats. */
export function townSuggestions(cities: readonly CityOption[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of [...cities.map((c) => c.short), ...PLACES.map((p) => p.name)]) {
    const key = placeKey(name);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** Kilometres between two points (latitude, longitude). */
export function km(a: readonly [number, number], b: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** A city's map centre: its first built-in centre, or the one an admin's city carries. */
export function cityCentre(
  city: string,
  cities: readonly CityOption[],
  builtIn: Readonly<Record<string, readonly (readonly [number, number])[]>>,
): readonly [number, number] | undefined {
  return builtIn[city]?.[0] ?? cities.find((c) => c.value === city)?.centre;
}

/**
 * Kitchens nearest first from a place, by their base city's centre (we never hold a kitchen's street address here),
 * ties by name. Kitchens whose base city has no centre go last. Filtering by who delivers happens before this.
 */
export function nearestFirst<K extends { base_city: string; business_name: string }>(
  kitchens: readonly K[],
  from: readonly [number, number],
  centreOf: (city: string) => readonly [number, number] | undefined,
): K[] {
  const dist = (k: K) => {
    const c = centreOf(k.base_city);
    return c ? km(from, c) : Number.POSITIVE_INFINITY;
  };
  return [...kitchens].sort((a, b) => dist(a) - dist(b) || a.business_name.localeCompare(b.business_name));
}

export type NewCityCheck =
  { ok: true; label: string; place: Place | null } | { ok: false; errors: Record<string, string> };

/**
 * An admin adding a city (founder, 2026-12-29): a place on our list that isn't part of a city we serve is fine, with
 * the list's spelling. A neighbourhood of a city we serve is refused. Any other name needs "Are you sure?" (a real
 * place the list lacks, like a campus or a First Nation's lands).
 */
export function checkNewCity(typed: string, confirmed: boolean, cities: readonly CityOption[]): NewCityCheck {
  const label = cleanTown(typed);
  const city = findCity(label, cities);
  if (city) return { ok: false, errors: { label: `${city.short} is already on the list.` } };
  const place = findPlace(label);
  if (place?.city) {
    const parent = cities.find((c) => c.value === place.city);
    if (parent) {
      return {
        ok: false,
        errors: {
          label: `${place.name} is part of ${parent.short}, which is already on the list. Customers who type ${place.name} get ${parent.short}.`,
        },
      };
    }
  }
  if (place) return { ok: true, label: place.name, place };
  if (!confirmed) {
    return {
      ok: false,
      errors: {
        confirm: `"${label}" isn't on our list of places in Metro Vancouver and the Fraser Valley. Check the spelling. If it is a real place, tick the box and add it again.`,
      },
    };
  }
  return { ok: true, label, place: null };
}

/** Places on our list that an admin can add as a city: in our area, not part of a city we serve. */
export const addablePlaces = (cities: readonly CityOption[]) =>
  PLACES.filter((p) => !p.city || !cities.some((c) => c.value === p.city)).map((p) => p.name);

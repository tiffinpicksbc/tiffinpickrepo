/**
 * Finds an added city's map centre with the BC government's free geocoder (geocoder.api.gov.bc.ca, no key, open
 * government licence), for "Use my location". Only the city's name is sent, never anyone's position.
 */

export const BC_GEOCODER = "https://geocoder.api.gov.bc.ca/addresses.json";

/** Our service area, generously: Metro Vancouver and the Fraser Valley. Mirrors service_cities_centre_check. */
export const AREA = { south: 48.9, north: 49.9, west: -123.8, east: -121.0 } as const;

export function geocoderUrl(label: string): string {
  const q = new URLSearchParams({
    addressString: `${label}, BC`,
    maxResults: "1",
    locationDescriptor: "any",
    outputSRS: "4326",
  });
  return `${BC_GEOCODER}?${q}`;
}

const sameName = (a: string, b: string) =>
  a
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim() ===
  b
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The centre from the geocoder's answer, or null unless it found a town or city (not a street that happens to match)
 * with the same name, inside our area.
 */
export function centreFromGeocoder(answer: unknown, label: string): { lat: number; lng: number } | null {
  const feature = (answer as { features?: unknown[] } | null)?.features?.[0] as
    | {
        geometry?: { coordinates?: unknown };
        properties?: { matchPrecision?: unknown; localityName?: unknown };
      }
    | undefined;
  const coords = feature?.geometry?.coordinates;
  const p = feature?.properties;
  if (!Array.isArray(coords) || typeof coords[0] !== "number" || typeof coords[1] !== "number") return null;
  if (p?.matchPrecision !== "LOCALITY" || typeof p.localityName !== "string") return null;
  if (!sameName(p.localityName, label)) return null;
  const [lng, lat] = coords as [number, number];
  if (lat < AREA.south || lat > AREA.north || lng < AREA.west || lng > AREA.east) return null;
  return { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4 };
}

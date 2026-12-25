// Rough centres of each service city (latitude, longitude), several for large cities,, for "Use my location". The match runs in the
// visitor's browser; their position is never sent to us. Close is good enough: we only need the city.

import type { City } from "./cities";

type Point = readonly [number, number];

export const CITY_CENTRES: Record<City, readonly Point[]> = {
  vancouver: [
    [49.2827, -123.1207],
    [49.2606, -123.1139],
    [49.2335, -123.0655],
    [49.2187, -123.1386],
  ],
  burnaby: [[49.2488, -122.9805]],
  surrey: [
    [49.1867, -122.849],
    [49.1907, -122.8018],
    [49.1325, -122.8424],
    [49.1515, -122.778],
    [49.1036, -122.7277],
    [49.0466, -122.786],
  ],
  richmond: [[49.1666, -123.1336]],
  coquitlam: [
    [49.2838, -122.7932],
    [49.2468, -122.8735],
  ],
  port_coquitlam: [[49.2625, -122.7811]],
  port_moody: [[49.2849, -122.8678]],
  new_westminster: [[49.2057, -122.911]],
  delta: [
    [49.0897, -123.083],
    [49.1586, -122.9091],
    [49.0167, -123.0833],
  ],
  north_vancouver_city: [[49.3165, -123.0688]],
  north_vancouver_district: [[49.3307, -123.0336]],
  west_vancouver: [[49.3286, -123.1602]],
  langley_city: [[49.1044, -122.6604]],
  langley_township: [
    [49.1335, -122.65],
    [49.1676, -122.64],
    [49.0566, -122.47],
    [49.0956, -122.5655],
  ],
  maple_ridge: [[49.2193, -122.5984]],
  pitt_meadows: [[49.2213, -122.6894]],
  white_rock: [[49.0253, -122.8026]],
  ubc_uel: [[49.2606, -123.246]],
  tsawwassen_first_nation: [[49.0386, -123.0837]],
  bowen_island: [[49.3836, -123.3365]],
  anmore: [[49.3144, -122.8564]],
  belcarra: [[49.3164, -122.9258]],
  lions_bay: [[49.4553, -123.2364]],
  abbotsford: [
    [49.0504, -122.3045],
    [49.0396, -122.4106],
  ],
  chilliwack: [[49.1579, -121.9515]],
  mission: [[49.1329, -122.3261]],
  hope: [[49.3858, -121.4419]],
  kent: [[49.2373, -121.7581]],
  harrison_hot_springs: [[49.3006, -121.7848]],
};

/** Farthest from a city centre we still treat as "in" our area, in km. */
const MAX_KM = 25;

/**
 * The nearest service city to a point, or null when the point is outside the area we serve. `added` holds the
 * centres of cities admins added (from the city list on the page).
 */
export function nearestCity(lat: number, lng: number, added: Record<string, Point> = {}): string | null {
  let best: string | null = null;
  let bestKm = Infinity;
  const all = [
    ...(Object.entries(CITY_CENTRES) as [City, readonly Point[]][]),
    ...Object.entries(added).map(([city, p]) => [city, [p]] as [string, readonly Point[]]),
  ];
  for (const [city, points] of all) {
    for (const [cLat, cLng] of points) {
      // Equirectangular distance: accurate enough across a region this size.
      const x = (lng - cLng) * Math.cos(((lat + cLat) / 2) * (Math.PI / 180));
      const km = Math.hypot(lat - cLat, x) * 111.32;
      if (km < bestKm) [best, bestKm] = [city, km];
    }
  }
  return bestKm <= MAX_KM ? best : null;
}

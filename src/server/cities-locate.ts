import "server-only";
import { centreFromGeocoder, geocoderUrl } from "@/lib/geo/bc-geocoder";
import { logError } from "@/lib/log";

/** An added city's map centre from the BC geocoder, or null (not found, outside our area, or the lookup failed). */
export async function locateCity(label: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(geocoderUrl(label), { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      logError("city geocode failed", { status: res.status });
      return null;
    }
    return centreFromGeocoder(await res.json(), label);
  } catch (error) {
    logError("city geocode failed", { message: error instanceof Error ? error.name : "unknown" });
    return null;
  }
}

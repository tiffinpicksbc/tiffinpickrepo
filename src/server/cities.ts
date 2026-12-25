import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { BUILT_IN_CITIES, REGIONS, type CityOption, type Region } from "@/lib/constants/cities";
import {
  CITY_HEALTH_AUTHORITY,
  HEALTH_AUTHORITIES,
  type HealthAuthorityId,
} from "@/lib/constants/health-authorities";
import { logError } from "@/lib/log";
import { serverEnv } from "@/server/env";

/** A service city with what forms, browse and permit guidance need. */
export type ServiceCity = CityOption & {
  healthAuthority: HealthAuthorityId;
  builtIn: boolean;
  ordersOpen: boolean;
};

const isRegion = (v: string | null): v is Region => REGIONS.some((r) => r.value === v);
const isAuthority = (v: string | null): v is HealthAuthorityId => v === "fraser" || v === "vch";

const builtIn = (): ServiceCity[] =>
  BUILT_IN_CITIES.map((c) => ({
    ...c,
    healthAuthority: CITY_HEALTH_AUTHORITY[c.value as keyof typeof CITY_HEALTH_AUTHORITY],
    builtIn: true,
    ordersOpen: false,
  }));

/**
 * Every service city: the built-in ones (labels from code) and those admins added (/admin/cities), in the order
 * the built-in list has, added cities after, by name. Once per request. If the lookup fails, the built-in cities.
 */
export const serviceCities = cache(async (): Promise<ServiceCity[]> => {
  const client = createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.rpc("service_city_list");
  if (error || !data) {
    logError("service_city_list failed", { code: error?.code });
    return builtIn();
  }
  const open = new Set(data.filter((r) => r.orders_open).map((r) => r.city));
  const added: ServiceCity[] = data
    .filter((r) => !r.built_in && r.label && isRegion(r.region) && isAuthority(r.health_authority))
    .map((r) => ({
      value: r.city,
      label: r.label!,
      short: r.label!,
      region: r.region as Region,
      ...(r.centre_lat !== null && r.centre_lng !== null
        ? { centre: [r.centre_lat, r.centre_lng] as const }
        : {}),
      healthAuthority: r.health_authority as HealthAuthorityId,
      builtIn: false,
      ordersOpen: open.has(r.city),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...builtIn().map((c) => ({ ...c, ordersOpen: open.has(c.value) })), ...added];
});

/** Plain options for client components (no server-only fields needed there). */
export async function cityOptions(): Promise<CityOption[]> {
  return (await serviceCities()).map(({ value, label, short, region, centre }) => ({
    value,
    label,
    short,
    region,
    ...(centre ? { centre } : {}),
  }));
}

/** Whether a submitted city is on the list. */
export async function isServiceCity(value: string): Promise<boolean> {
  return (await serviceCities()).some((c) => c.value === value);
}

/** The health authority that issues food permits in a city, built-in or added. */
export async function healthAuthorityOf(city: string) {
  const id = (await serviceCities()).find((c) => c.value === city)?.healthAuthority;
  return id ? HEALTH_AUTHORITIES[id] : undefined;
}

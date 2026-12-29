import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { AddCityForm } from "@/components/admin/add-city-form";
import { addablePlaces } from "@/lib/geo/towns";
import { REGIONS } from "@/lib/constants/cities";
import { requireAdmin } from "@/server/admin/auth";
import { findCityOnMap, setCityOrdering } from "@/server/actions/admin-cities";
import { serviceCities } from "@/server/cities";
import { liveKitchens } from "@/server/kitchens";

export const metadata: Metadata = { title: "Cities" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CitiesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Cities searchParams={searchParams} />
    </Suspense>
  );
}

const MAP_NOTES: Record<string, string> = {
  found: 'Found it on the map. "Use my location" now knows that city.',
  missing:
    "The BC geocoder didn't find a town by that name in our area, so \"Use my location\" still doesn't know it. Customers there can pick it from the list.",
};

async function Cities({ searchParams }: { searchParams: SearchParams }) {
  const { map } = await searchParams;
  const mapNote = typeof map === "string" ? MAP_NOTES[map] : undefined;
  const { supabase } = await requireAdmin();
  const [{ data: rows }, kitchens, cities] = await Promise.all([
    supabase.from("service_cities").select("city, orders_open"),
    liveKitchens(),
    serviceCities(),
  ]);
  const byCity = new Map((rows ?? []).map((r) => [r.city, r]));
  const pausedCount = (rows ?? []).filter((r) => !r.orders_open).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Cities</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Ordering opens by itself in a city once a listed kitchen delivers there (new kitchens show up for
          customers as they join). Pause a city only to stop new orders there for a while; orders already
          placed carry on. Every change is logged.
        </p>
        <p className="mt-2 text-sm font-semibold">
          {pausedCount === 0
            ? "No city is paused."
            : `Ordering is paused in ${pausedCount} of ${cities.length} cities.`}
        </p>
        {mapNote && (
          <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
            {mapNote}
          </p>
        )}
      </div>

      <section
        aria-labelledby="add-city-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="add-city-heading" className="text-xl font-bold">
          Add a city
        </h2>
        <p className="mt-1 mb-5 max-w-2xl text-sm text-muted">
          Pick the place from the list. It appears in every city list (sign-up, kitchen delivery areas,
          browse) and gets its own page. Ordering there opens once a kitchen delivers there. A city can&apos;t
          be removed once added, because orders and kitchens point to it.
        </p>
        <AddCityForm places={addablePlaces(cities)} />
      </section>

      {REGIONS.map((region) => (
        <section key={region.value} aria-labelledby={`region-${region.value}`} className="space-y-3">
          <h2 id={`region-${region.value}`} className="text-xl font-bold">
            {region.label}
          </h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {cities
              .filter((c) => c.region === region.value)
              .map((c) => {
                const row = byCity.get(c.value);
                const open = row?.orders_open ?? false;
                const listed = kitchens.filter((k) => k.cities.includes(c.value)).length;
                const name = c.short;
                return (
                  <li key={c.value} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-semibold">{name}</p>
                      <p className="text-sm text-muted">
                        {!open
                          ? "Ordering paused"
                          : listed > 0
                            ? "Ordering open"
                            : "Opens when a kitchen delivers here"}
                        {" · "}
                        {listed} listed {listed === 1 ? "kitchen delivers" : "kitchens deliver"} here
                        {!c.builtIn && (c.centre ? " · on the map" : " · not on the map yet")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!c.builtIn && !c.centre && (
                        <form action={findCityOnMap}>
                          <input type="hidden" name="city" value={c.value} />
                          <Button type="submit" variant="secondary" aria-label={`Find on the map: ${name}`}>
                            Find on the map
                          </Button>
                        </form>
                      )}
                      <form action={setCityOrdering}>
                        <input type="hidden" name="city" value={c.value} />
                        <input type="hidden" name="open" value={open ? "false" : "true"} />
                        <Button
                          type="submit"
                          variant={open ? "secondary" : "primary"}
                          aria-label={`${open ? "Pause" : "Resume"} ordering in ${name}`}
                        >
                          {open ? "Pause ordering" : "Resume ordering"}
                        </Button>
                      </form>
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

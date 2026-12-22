import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { AddCityForm } from "@/components/admin/add-city-form";
import { REGIONS } from "@/lib/constants/cities";
import { requireAdmin } from "@/server/admin/auth";
import { setCityOrdering } from "@/server/actions/admin-cities";
import { serviceCities } from "@/server/cities";
import { liveKitchens } from "@/server/kitchens";

export const metadata: Metadata = { title: "Cities" };

export default function CitiesPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Cities />
    </Suspense>
  );
}

const openedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

async function Cities() {
  const { supabase } = await requireAdmin();
  const [{ data: rows }, kitchens, cities] = await Promise.all([
    supabase.from("service_cities").select("city, orders_open, opened_at"),
    liveKitchens(),
    serviceCities(),
  ]);
  const byCity = new Map((rows ?? []).map((r) => [r.city, r]));
  const openCount = (rows ?? []).filter((r) => r.orders_open).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Cities</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Customers can browse kitchens in every city. Ordering opens one city at a time: turn it on once
          kitchens there are ready. Cities that are not open show &ldquo;Ordering opens soon&rdquo;. Every
          change is logged.
        </p>
        <p className="mt-2 text-sm font-semibold">
          Ordering is open in {openCount} of {cities.length} cities.
        </p>
      </div>

      <section
        aria-labelledby="add-city-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="add-city-heading" className="text-xl font-bold">
          Add a city
        </h2>
        <p className="mt-1 mb-5 max-w-2xl text-sm text-muted">
          It appears in every city list (sign-up, kitchen delivery areas, browse) and gets its own page.
          Ordering there starts closed. A city can&apos;t be removed once added, because orders and kitchens
          point to it.
        </p>
        <AddCityForm />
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
                        {open && row?.opened_at
                          ? `Ordering open since ${openedOn(row.opened_at)}`
                          : "Not open yet"}
                        {" · "}
                        {listed} listed {listed === 1 ? "kitchen delivers" : "kitchens deliver"} here
                      </p>
                    </div>
                    <form action={setCityOrdering}>
                      <input type="hidden" name="city" value={c.value} />
                      <input type="hidden" name="open" value={open ? "false" : "true"} />
                      <Button
                        type="submit"
                        variant={open ? "secondary" : "primary"}
                        aria-label={`${open ? "Close" : "Open"} ordering in ${name}`}
                      >
                        {open ? "Close ordering" : "Open ordering"}
                      </Button>
                    </form>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

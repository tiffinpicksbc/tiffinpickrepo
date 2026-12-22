import type { Metadata } from "next";
import Link from "next/link";
import { CAMPUSES } from "@/lib/constants/campuses";
import { citySlug, REGIONS } from "@/lib/constants/cities";
import { cityOptions } from "@/server/cities";

export const metadata: Metadata = {
  title: "Cities we serve",
  description:
    "Indian tiffin service across Metro Vancouver and the Fraser Valley: Vancouver, Surrey, Burnaby, Richmond, Abbotsford and more. Find your city and join the waitlist.",
  alternates: { canonical: "/tiffin" },
};

export default async function CitiesPage() {
  const cities = await cityOptions();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-6 sm:pt-16">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Cities we serve</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">
        Tiffin Picks is launching across Metro Vancouver and the Fraser Valley. Pick your city to see
        what&apos;s coming and join its waitlist.
      </p>
      {REGIONS.map((r) => (
        <section key={r.value} aria-labelledby={`region-${r.value}`} className="mt-12">
          <h2 id={`region-${r.value}`} className="text-xl font-bold">
            {r.label}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cities
              .filter((c) => c.region === r.value)
              .map((c) => {
                const campuses = CAMPUSES.filter((k) => k.city === c.value).length;
                return (
                  <li key={c.value}>
                    <Link
                      href={`/tiffin/${citySlug(c.value)}`}
                      className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 hover:border-ink"
                    >
                      <span>
                        <span className="block font-semibold">{c.short}</span>
                        {campuses > 0 && (
                          <span className="block text-sm text-muted">
                            {campuses} {campuses === 1 ? "campus" : "campuses"}
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

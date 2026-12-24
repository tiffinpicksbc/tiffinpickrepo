import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/server/admin/auth";
import { setHomeDesign } from "@/server/actions/admin-site";
import { homeDesign, type HomeDesign } from "@/server/kitchens";

export const metadata: Metadata = { title: "Home page" };

export default function SitePage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Site />
    </Suspense>
  );
}

const designs: { value: HomeDesign; label: string; about: string }[] = [
  {
    value: "editorial",
    label: "New desktop design",
    about:
      "Large food photo at the top with the city search over it, a serif headline, a floating menu bar, a row of meal styles you can scroll, and sections on a warm paper background.",
  },
  {
    value: "original",
    label: "Original",
    about:
      "The home page as it was on 24 December 2026: headline and city search on the left, four meal pictures on the right.",
  },
];

async function Site() {
  await requireAdmin();
  const current = await homeDesign();
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Home page</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Choose how the home page looks on computers. Phones always show the phone layout. The change shows
          on the live site straight away, and every change is logged.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {designs.map((d) => {
          const on = d.value === current;
          return (
            <li
              key={d.value}
              className={`rounded-2xl border p-5 sm:p-6 ${on ? "border-brand bg-brand-soft" : "border-line bg-surface"}`}
            >
              <h2 className="text-xl font-bold">{d.label}</h2>
              <p className="mt-2 text-sm text-muted">{d.about}</p>
              {on ? (
                <p className="mt-4 font-semibold text-brand">Showing now</p>
              ) : (
                <form action={setHomeDesign} className="mt-4">
                  <input type="hidden" name="design" value={d.value} />
                  <Button type="submit" variant="secondary">
                    Show {d.label.toLowerCase()}
                  </Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">
        <a href="/" target="_blank" rel="noopener" className="font-semibold text-brand underline">
          Open the home page
        </a>{" "}
        to see it.
      </p>
    </div>
  );
}

import Link from "next/link";
import { Fragment } from "react";
import { LocationButton } from "@/components/demo/location-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { CityOptions } from "@/components/forms/form-parts";
import type { CityOption } from "@/lib/constants/cities";

// The new desktop home page's hero (founder, 2026-12-24, after the 21st.dev meal-planning template): a large food
// photo that opens out from an inset card, a serif headline that rises word by word, the city search in a frosted card
// and a floating "pick your style" card. Shown from 1024 px only; phones keep their own hero. Motion is CSS
// (`.ed-*` in globals.css) and stops under reduced motion. The photo is an illustration made for us, never any
// kitchen's own food.

const HEADLINE = "Tiffin and meal plans from local kitchens near you";

const styles = [
  { label: "Indian thali", style: "indian", image: "indian" },
  { label: "Gym meal prep", style: "high_protein", image: "gym" },
  { label: "Veg protein bowl", style: "high_protein", image: "vegprotein" },
  { label: "Punjabi tiffin", style: "indian", image: "punjabi" },
];

// A transparent pixel: phones match no <source>, so they never download the large photo.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export function EditorialHero({ cities }: { cities: CityOption[] }) {
  return (
    <section aria-labelledby="ed-heading" className="ed-hero hidden lg:block">
      <div className="ed-fold">
        <div className="ed-card">
          <picture>
            <source
              media="(min-width: 64rem)"
              srcSet="/images/hero-desktop-1024.webp 1024w, /images/hero-desktop-1600.webp 1600w"
              sizes="100vw"
            />
            <img
              src={PIXEL}
              alt="An illustration of a home-cooked Indian lunch: a steel tiffin with dal, curry, rice and rotis."
              width={1600}
              height={900}
              fetchPriority="high"
              className="ed-photo"
            />
          </picture>
          <div className="ed-shade" aria-hidden="true" />

          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-8 pb-12 text-center text-white">
            <h1
              id="ed-heading"
              className="ed-title max-w-5xl font-editorial text-[5.75rem] leading-[0.95] text-balance"
            >
              {HEADLINE.split(" ").map((w, i) => (
                <Fragment key={i}>
                  <span className="ed-w" style={{ "--i": i } as React.CSSProperties}>
                    {w}
                  </span>{" "}
                </Fragment>
              ))}
            </h1>
            <p className="ed-sub mt-5 max-w-2xl text-xl text-white/85">
              Traditional Indian tiffin, balanced meals and high-protein plans, cooked fresh by permit-checked
              kitchens across Metro Vancouver and the Fraser Valley.
            </p>
            <form
              action="/kitchens"
              className="ed-search mt-8 flex w-full max-w-xl items-end gap-3 rounded-[1.75rem] bg-white/90 p-3 pl-5 text-left text-ink shadow-xl backdrop-blur"
            >
              <div className="min-w-0 flex-1">
                <label htmlFor="ed-city" className="block text-sm font-semibold">
                  Where should it come?
                </label>
                <Select id="ed-city" name="city" defaultValue="" className="mt-1 font-semibold">
                  <CityOptions placeholder="Choose your city" cities={cities} />
                </Select>
              </div>
              <Button type="submit" className="rounded-full px-6">
                Find kitchens
              </Button>
            </form>
            <div className="ed-sub mt-3 flex items-center gap-4 text-sm text-white/85">
              <LocationButton selectId="ed-city" compact />
              <Link href="/demo" className="font-semibold text-white underline-offset-4 hover:underline">
                See a preview with sample kitchens
              </Link>
            </div>
          </div>

          <nav aria-label="Meal styles" className="ed-widget">
            <p className="text-sm font-semibold">What do you feel like?</p>
            <ul className="mt-3 space-y-2">
              {styles.map((s) => (
                <li key={s.image}>
                  <Link
                    href={`/kitchens?style=${s.style}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 font-semibold hover:bg-ink/5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- small local thumbnail */}
                    <img
                      src={`/images/style-${s.image}-320.webp`}
                      alt=""
                      width={44}
                      height={44}
                      loading="lazy"
                      className="size-11 rounded-lg object-cover"
                    />
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Illustrations</p>
          </nav>
        </div>
      </div>
    </section>
  );
}

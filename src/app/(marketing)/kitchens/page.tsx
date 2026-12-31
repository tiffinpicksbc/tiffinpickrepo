import { SignedInSwitch } from "@/components/account/signed-in-switch";
import { PriceRange } from "@/components/kitchens/price-range";
import { TIFFY } from "@/lib/tiffy/answer";
import type { Metadata } from "next";
import { MEAL_STYLES } from "@/lib/constants/meal-styles";
import Link from "next/link";
import { CompareTray } from "@/components/demo/compare";
import { FilterChips } from "@/components/demo/filter-chips";
import { LocationButton } from "@/components/demo/location-button";
import { CityOptions } from "@/components/forms/form-parts";
import { LiveKitchenCard } from "@/components/kitchens/kitchen-card";
import { OutsideKitchens } from "@/components/kitchens/outside-kitchens";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ALLERGENS, allergenLabel } from "@/lib/constants/allergens";
import { shortCityLabel, type CityOption } from "@/lib/constants/cities";
import { labelFor, PICKABLE_DIETS } from "@/lib/constants/options";
import {
  andList,
  cardOpensSoon,
  filterKitchens,
  LIVE_SORTS,
  dollars,
  priceBounds,
  priceParam,
  sortKitchens,
  type LiveKitchen,
} from "@/lib/marketplace/listing";
import { ISO_WEEKDAYS } from "@/lib/validation/menu";
import { kitchenRatings, liveKitchens, openCities, testKitchensForMe } from "@/server/kitchens";
import { cityOptions } from "@/server/cities";
import { CITY_CENTRES } from "@/lib/constants/city-centres";
import { cityCentre, cleanTown, matchTown, nearestFirst } from "@/lib/geo/towns";
import { whereLabel } from "@/lib/geo/where";
import { waitlistAccount } from "@/server/waitlist-account";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const any = (await liveKitchens()).length > 0;
  return {
    title: "Tiffin kitchens that deliver to you",
    description:
      "Compare local tiffin and meal-plan kitchens in Metro Vancouver and the Fraser Valley: plans, prices per meal, diets, allergens and delivery days.",
    alternates: { canonical: "/kitchens" },
    // Indexed once there is something to find.
    robots: { index: any, follow: true },
  };
}

/** Props for the "Not on Tiffin Picks yet" section: where they are, and this page's address for its buttons. */
function outsideProps(
  params: Record<string, string | string[] | undefined>,
  city: string | null,
  town: string | null,
) {
  const keep = ["city", "town", "diet", "style", "trial", "avoid", "day", "min", "max", "sort"]
    .flatMap((key) => many(params[key]).map((v) => `${key}=${encodeURIComponent(v)}`))
    .join("&");
  const one = (v: unknown) => (typeof v === "string" ? v : undefined);
  return {
    city,
    town,
    back: `/kitchens${keep ? `?${keep}` : ""}`,
    showAll: params.outside === "all",
    done: one(params.done),
    doneKitchen: one(params.k),
  };
}

const pick = (value: unknown, allowed: (v: string) => boolean) =>
  typeof value === "string" && allowed(value) ? value : "";
const NEAREST = "nearest";
const many = (value: unknown) => [value].flat().filter((v): v is string => typeof v === "string");

/** What the home page's "tell Tiffy" box did (`findMeals`). */
const FINDER_NOTES: Record<string, string> = {
  tiffy: `${TIFFY} set these filters from what you wrote. Change any of them below.`,
  words: "We set these filters from what you wrote. Change any of them below.",
  none: "We couldn't tell what you're after from that. Pick what you want below.",
};

export default async function KitchensPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28">
      <h1 className="font-display text-4xl leading-tight sm:text-5xl">Find tiffin that delivers to you</h1>
      <p className="mt-1 text-muted">
        Every kitchen you can order from here has had its food permit checked by our team. Kitchens cook and
        deliver their own food.
      </p>
      <AlreadyRegistered searchParams={searchParams} />
      <Results searchParams={searchParams} />
    </div>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const [params, listed, testing, open, ratings, cities] = await Promise.all([
    searchParams,
    liveKitchens(),
    testKitchensForMe(),
    openCities(),
    kitchenRatings(),
    cityOptions(),
  ]);
  const cityValues = new Set(cities.map((c) => c.value));
  // Testers (admins and their +tag aliases) also see test kitchens; no one else does.
  const all = [...listed, ...testing];
  if (all.length === 0) return <NoKitchensYet params={params} cities={cities} />;

  // The town they signed up with (city search): nearest kitchens first. A town names its city when none is picked, so
  // only kitchens that deliver there show. A town outside the cities we serve has no city, and then no kitchen
  // delivers there: we say so and suggest none.
  const town = cleanTown(pick(params.town, () => true));
  const match = town ? matchTown(town, cities) : undefined;
  const city = pick(params.city, (v) => cityValues.has(v)) || (match?.city ?? "");
  const outside = !!town && !city;
  const from = match?.place && (!city || match.city === city) ? match.place : undefined;
  const diets = PICKABLE_DIETS.map((d) => d.value).filter((v) => many(params.diet).includes(v));
  // Only allergens some kitchen lists, so every chip changes the results.
  const avoidChoices = ALLERGENS.filter((a) =>
    all.some((k) => k.allergens_contains.includes(a.value) || k.allergens_may_contain.includes(a.value)),
  ).map((a) => ({ value: a.value, label: a.label.replace(" (gluten)", "") }));
  const avoid = avoidChoices.map((a) => a.value).filter((v) => many(params.avoid).includes(v));
  const sort =
    pick(params.sort, (v) => LIVE_SORTS.some((s) => s.value === v) || (v === NEAREST && !!from)) ||
    (from ? NEAREST : "per_meal");
  const bounds = priceBounds(all);
  const minCents = priceParam(
    pick(params.min, () => true),
    bounds,
    "min",
  );
  const maxCents = priceParam(
    pick(params.max, () => true),
    bounds,
    "max",
  );
  const day = pick(params.day, (v) => /^[1-7]$/.test(v));
  const trial = params.trial === "1";
  const styles = MEAL_STYLES.map((s) => s.value as string).filter((v) => many(params.style).includes(v));

  const filtered = filterKitchens(outside ? [] : all, {
    city: city || undefined,
    diets,
    avoid,
    minPerMealCents: minCents,
    maxPerMealCents: maxCents,
    weekday: day ? Number(day) : undefined,
    trialOnly: trial,
    styles,
  });
  const kitchens =
    sort === NEAREST && from
      ? nearestFirst(filtered, [from.lat, from.lng], (c) => cityCentre(c, cities, CITY_CENTRES))
      : sortKitchens(filtered, sort);
  const filterKey = [
    city,
    sort,
    minCents,
    maxCents,
    day,
    trial,
    ...styles,
    "/",
    ...diets,
    "/",
    ...avoid,
  ].join("|");
  const href = (next: {
    diets?: readonly string[];
    avoid?: readonly string[];
    styles?: readonly string[];
  }) => {
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    if (town) q.set("town", town);
    for (const s of next.styles ?? styles) q.append("style", s);
    for (const d of next.diets ?? diets) q.append("diet", d);
    for (const a of next.avoid ?? avoid) q.append("avoid", a);
    if (sort !== (from ? NEAREST : "per_meal")) q.set("sort", sort);
    if (minCents) q.set("min", String(minCents));
    if (maxCents) q.set("max", String(maxCents));
    if (day) q.set("day", day);
    if (trial) q.set("trial", "1");
    const query = q.toString();
    return query ? `/kitchens?${query}` : "/kitchens";
  };
  const one = kitchens.length === 1;
  const heading = [
    `${kitchens.length} ${one ? "kitchen" : "kitchens"}`,
    diets.length > 0 && `with ${andList(diets.map((d) => labelFor(PICKABLE_DIETS, d)))} meals`,
    city
      ? `${one ? "delivers" : "deliver"} to ${shortCityLabel(city)}${sort === NEAREST && from ? `, nearest to ${from.name} first` : ""}`
      : "across Metro Vancouver and the Fraser Valley",
    minCents && maxCents
      ? `from ${dollars(minCents)} to ${dollars(maxCents)} a meal`
      : maxCents
        ? `up to ${dollars(maxCents)} a meal`
        : minCents && `from ${dollars(minCents)} a meal`,
    day && `on ${ISO_WEEKDAYS[Number(day) - 1].label}s`,
    avoid.length > 0 && `without ${andList(avoid.map((a) => allergenLabel(a).toLowerCase()))}`,
  ]
    .filter(Boolean)
    .join(" ");

  const asked = FINDER_NOTES[String(params.asked ?? "")];

  return (
    <>
      {asked && (
        <p role="status" className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-sm">
          {asked}
        </p>
      )}
      {/* Keyed on the filters so the fields show the new choice after each in-app navigation. */}
      <form
        key={filterKey}
        id="kitchen-filters"
        action="/kitchens"
        className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-line p-3 shadow-sm lg:grid-cols-[1.4fr_1fr_1fr_1fr]"
      >
        <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-2 lg:col-span-1">
          <FilterSelect id="kitchens-city" label="Your city">
            <Select
              id="kitchens-city"
              name="city"
              defaultValue={city}
              className="border-0 bg-cream font-semibold"
            >
              <CityOptions placeholder="All cities" cities={cities} />
            </Select>
          </FilterSelect>
          <LocationButton selectId="kitchens-city" compact />
        </div>
        <FilterSelect id="kitchens-day" label="Delivery day">
          <Select id="kitchens-day" name="day" defaultValue={day} className="border-0 bg-cream">
            <option value="">Any day</option>
            {ISO_WEEKDAYS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </Select>
        </FilterSelect>
        <div className="col-span-2 lg:col-span-1">
          <PriceRange low={bounds.low} high={bounds.high} min={minCents} max={maxCents} />
        </div>
        <FilterSelect id="kitchens-sort" label="Sort by">
          <Select id="kitchens-sort" name="sort" defaultValue={sort} className="border-0 bg-cream">
            {from && <option value={NEAREST}>Nearest to {from.name}</option>}
            {LIVE_SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          {town && <input type="hidden" name="town" value={town} />}
        </FilterSelect>
        <div className="col-span-2 flex items-end justify-between gap-3 lg:col-span-4">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold whitespace-nowrap">
            <input
              type="checkbox"
              name="trial"
              value="1"
              defaultChecked={trial}
              className="size-4 accent-[#0e6b4f]"
            />
            Has a trial meal
          </label>
          <Button type="submit" className="ml-auto">
            Show kitchens
          </Button>
        </div>
      </form>

      <FilterChips
        key={`style-${filterKey}`}
        kind="style"
        formId="kitchen-filters"
        name="style"
        legend="Style"
        choices={MEAL_STYLES}
        selected={styles}
        clearHref={href({ styles: [] })}
        clearLabel="Any style"
      />
      <FilterChips
        key={`diet-${filterKey}`}
        kind="diet"
        formId="kitchen-filters"
        name="diet"
        legend="Diet"
        choices={PICKABLE_DIETS}
        selected={diets}
        clearHref={href({ diets: [] })}
        clearLabel="Any diet"
      />
      {avoidChoices.length > 0 && (
        <FilterChips
          key={`avoid-${filterKey}`}
          kind="avoid"
          formId="kitchen-filters"
          name="avoid"
          legend="Hide kitchens using"
          choices={avoidChoices}
          selected={avoid}
          clearHref={href({ avoid: [] })}
          clearLabel="Show all"
        />
      )}
      {avoid.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Hides kitchens whose dishes contain or may contain what you picked, as the kitchens list them. Home
          kitchens can&apos;t rule out traces, so if you have a severe allergy, ask the kitchen before you
          order.
        </p>
      )}

      {city && !open.includes(city) && (
        <p role="status" className="mt-6 rounded-2xl border border-line bg-cream p-4">
          <span className="font-semibold">Ordering opens soon in {shortCityLabel(city)}.</span>{" "}
          <span className="text-muted">
            You can browse and compare kitchens now.
            <SignedInSwitch
              signedIn={null}
              signedOut={
                <>
                  {" "}
                  <Link
                    href="/signup"
                    className="font-semibold text-brand underline-offset-4 hover:underline"
                  >
                    Sign up
                  </Link>{" "}
                  so you&apos;re ready to order.
                </>
              }
            />
          </span>
        </p>
      )}

      {outside ? (
        <OutsideTown town={town} />
      ) : (
        <section aria-labelledby="results-heading" className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="results-heading" className="text-xl font-bold">
              {heading}
            </h2>
            <p className="text-sm text-muted">Tap Compare on up to 3 kitchens to see them side by side.</p>
          </div>
          {kitchens.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-line p-8 text-center">
              <p className="font-semibold">No kitchens match yet</p>
              <p className="mx-auto mt-1 max-w-md text-muted">
                Try fewer filters. New kitchens show up here as they join.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <ButtonLink href="/kitchens" variant="secondary">
                  Clear filters
                </ButtonLink>
                <SignedInSwitch signedIn={null} signedOut={<ButtonLink href="/signup">Sign up</ButtonLink>} />
              </div>
            </div>
          ) : (
            <ul className="mt-5 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {kitchens.map((k) => (
                <li key={k.slug} className="flex">
                  <LiveKitchenCard
                    kitchen={k}
                    rating={ratings.get(k.slug)}
                    opensSoon={cardOpensSoon(k.cities, open, city || undefined)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <OutsideKitchens {...outsideProps(params, city || null, town || null)} />
      <CompareTray scope="live" names={names(all)} />
    </>
  );
}

/** A town outside the cities we serve: no kitchen delivers there, so none is suggested (founder, 2026-12-29). */
async function OutsideTown({ town }: { town: string }) {
  const account = await waitlistAccount();
  const theirs = account?.entry?.town === town && !account.entry.city;
  return (
    <section role="status" className="mt-8 rounded-2xl border border-line p-6 sm:p-8">
      <h2 className="text-xl font-bold">No kitchen delivers to {town} yet</h2>
      <p className="mt-2 max-w-2xl text-muted">
        {theirs
          ? `You're signed up for ${town}, so we know people want tiffins there. Nothing more to do for now.`
          : `Kitchens on Tiffin Picks deliver to the cities in the list above. Pick one if you can get meals delivered there.`}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink href="/demo">See the sample kitchens</ButtonLink>
        {theirs && (
          <ButtonLink href="/account/welcome?edit=1" variant="secondary">
            Change your details
          </ButtonLink>
        )}
      </div>
    </section>
  );
}

const names = (kitchens: readonly LiveKitchen[]) =>
  Object.fromEntries(kitchens.map((k) => [k.slug, k.business_name]));

/** Someone who signs up again with an email we already have is told so, not signed up twice. */
async function AlreadyRegistered({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const back = params.back === "1";
  if (params.registered !== "1" && !back) return null;
  const account = await waitlistAccount();
  const label = account?.entry ? whereLabel(account.entry) : null;
  if (!account || !label) return null;
  return (
    <p role="status" className="mt-5 rounded-2xl border border-line bg-surface px-4 py-3">
      {back ? (
        <>
          Welcome back. You&apos;re logged in as <strong>{account.email}</strong>, showing kitchens for{" "}
          <strong>{label}</strong>.{" "}
        </>
      ) : (
        <>
          You were already registered as <strong>{account.email}</strong>, for <strong>{label}</strong>.
          Welcome back.{" "}
        </>
      )}
      <Link
        href="/account/welcome?edit=1"
        className="font-semibold text-brand underline-offset-4 hover:underline"
      >
        Change your details
      </Link>
    </p>
  );
}

/** Before any kitchen is listed. Signed-up customers are told they're set, never sent back to sign up (founder,
 * 2026-12-24: signing up and pressing "See kitchens" went round in a loop). */
async function NoKitchensYet({
  params,
  cities,
}: {
  params: Record<string, string | string[] | undefined>;
  cities: CityOption[];
}) {
  const account = await waitlistAccount();
  const entry = account?.entry;
  // Where they are: the page's city or town, else what they signed up with.
  const typedTown = cleanTown(pick(params.town, () => true));
  const typedCity = pick(params.city, (v) => cities.some((c) => c.value === v));
  const where =
    typedCity || typedTown
      ? { city: typedCity || matchTown(typedTown, cities)?.city || null, town: typedTown || null }
      : { city: entry?.city ?? null, town: entry?.town ?? null };
  const outside = <OutsideKitchens {...outsideProps(params, where.city, where.town)} />;
  const note = <FinderEmptyNote params={params} />;
  const label = entry ? whereLabel(entry) : null;
  if (account && entry && !entry.city && label) {
    return (
      <>
        {note}
        {outside}
        <section className="mt-8 rounded-2xl border border-line p-6 sm:p-8">
          <h2 className="text-xl font-bold">You&apos;re signed up for {label}</h2>
          <p className="mt-2 max-w-2xl text-muted">
            No kitchen delivers to {label} yet. You&apos;re signed up, so we know people want tiffins there.
            Nothing more to do for now.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/demo">See the sample kitchens</ButtonLink>
            <ButtonLink href="/account/welcome?edit=1" variant="secondary">
              Change your details
            </ButtonLink>
          </div>
        </section>
      </>
    );
  }
  if (account) {
    return (
      <>
        {note}
        {outside}
        <section className="mt-8 rounded-2xl border border-line p-6 sm:p-8">
          <h2 className="text-xl font-bold">
            {label ? `You're signed up for ${label}` : "You're signed in"}
          </h2>
          <p className="mt-2 max-w-2xl text-muted">
            Our first kitchens are getting ready. We list a kitchen only after our team has checked its food
            permit, and kitchens show up here as they start delivering
            {label ? ` to ${label}` : " to your city"}. Nothing more to do for now.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/demo">See the sample kitchens</ButtonLink>
            <ButtonLink href={label ? "/account/welcome?edit=1" : "/account/welcome"} variant="secondary">
              {label ? "Change city" : "Pick your city"}
            </ButtonLink>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      {note}
      {outside}
      <section className="mt-8 rounded-2xl border border-line p-6 sm:p-8">
        <h2 className="text-xl font-bold">Our first kitchens are getting ready</h2>
        <p className="mt-2 max-w-2xl text-muted">
          We list a kitchen only after our team has checked its food permit. Sign up and kitchens show up here
          as they start delivering to your city. Until then, you can try the{" "}
          <Link href="/demo" className="font-semibold text-brand underline-offset-4 hover:underline">
            demo with sample kitchens
          </Link>
          .
        </p>
        <ButtonLink href="/signup" className="mt-5">
          Sign up
        </ButtonLink>
      </section>
    </>
  );
}

function FilterSelect({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block px-1 text-xs font-semibold text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * The home page's "tell Tiffy" box before any kitchen is listed: say so plainly, and offer the sample kitchens with
 * the same city, diets and allergens (the filters the demo has).
 */
function FinderEmptyNote({ params }: { params: Record<string, string | string[] | undefined> }) {
  const asked = String(params.asked ?? "");
  if (asked !== "tiffy" && asked !== "words") return null;
  const q = new URLSearchParams();
  if (typeof params.city === "string") q.set("city", params.city);
  for (const d of many(params.diet)) q.append("diet", d);
  for (const a of many(params.avoid)) q.append("avoid", a);
  const href = `/demo${q.size ? `?${q}` : ""}`;
  return (
    <p role="status" className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-sm">
      {asked === "tiffy" ? TIFFY : "We"} understood what you&apos;re after, but no kitchens are listed yet.{" "}
      <Link href={href} className="font-semibold text-brand underline">
        See sample kitchens like that
      </Link>
      .
    </p>
  );
}

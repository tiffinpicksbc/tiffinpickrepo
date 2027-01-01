import Link from "next/link";
import { OutsideKitchenCard } from "@/components/kitchens/outside-kitchen-card";
import { CityOptions } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { shortCityLabel } from "@/lib/constants/cities";
import { cityOptions } from "@/server/cities";
import { deliversHere, OUTSIDE_SOURCE } from "@/lib/outside/kitchens";
import { sharedAsked } from "@/server/outside/asked";
import { myOutsideMarks, outsideKitchens } from "@/server/outside/read";

const FIRST = 6;

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const DONE: Record<string, string> = {
  saved: "Saved. You'll find it under My orders, Saved kitchens.",
  removed: "Removed from your saved kitchens.",
  asked: "Thanks. We'll let them know people want to order from them on Tiffin Picks.",
  error: "Sorry, that didn't work. Please try again.",
};

/**
 * Kitchens not on Tiffin Picks yet that say they deliver where the visitor is (founder, 2026-12-31). Never one that
 * doesn't deliver there. While we don't know where they are, every kitchen that delivers somewhere we serve, with a
 * city picker (founder: "I don't see there yet").
 */
export async function OutsideKitchens({
  city,
  town,
  back,
  showAll,
  done,
  doneKitchen,
  catering = false,
}: {
  /** On /catering: the same kitchens, worded for events (we don't know which of them cater). */
  catering?: boolean;
  city: string | null;
  town: string | null;
  /** This page's path and query, without done=, for the buttons to come back to. */
  back: string;
  showAll: boolean;
  done?: string;
  doneKitchen?: string;
}) {
  const anywhere = !city && !town;
  const [all, { signedIn, marks }, waiting, cities] = await Promise.all([
    outsideKitchens(),
    myOutsideMarks(),
    sharedAsked(),
    anywhere ? cityOptions() : Promise.resolve([]),
  ]);
  const here = all
    .filter((k) => (anywhere ? k.serves.length > 0 : deliversHere(k, { city, town })))
    // the most asked-for first, then kitchens with prices
    .sort(
      (a, b) =>
        (waiting.get(b.id)?.people ?? 0) - (waiting.get(a.id)?.people ?? 0) ||
        Number(b.plans.length > 0) - Number(a.plans.length > 0),
    );
  if (here.length === 0) return null;
  const place = city ? shortCityLabel(city) : town;
  const shown = showAll ? here : here.slice(0, FIRST);
  const note = done && DONE[done];
  const checked = here
    .map((k) => k.checked_on)
    .filter(Boolean)
    .sort()
    .at(-1);
  return (
    <section aria-labelledby="outside-heading" className="mt-8">
      <h2 id="outside-heading" className="text-xl font-bold">
        Not on Tiffin Picks yet
      </h2>
      <p className="mt-1 max-w-3xl text-muted">
        {anywhere
          ? `${here.length} kitchens in Metro Vancouver and the Fraser Valley`
          : here.length === 1
            ? `This kitchen delivers to ${place} but`
            : `These ${here.length} kitchens deliver to ${place} but`}
        {here.length === 1 && !anywhere ? " hasn't" : " haven't"} joined, so you can&apos;t order here and our
        team hasn&apos;t checked {here.length === 1 ? "its permit" : "their permits"}.{" "}
        {catering
          ? "Many tiffin kitchens also cook for parties and events: call or visit the website to ask whether they cater, or ask them to join."
          : "Call, visit the website, or ask them to join."}{" "}
        Details are from their own websites, read by {OUTSIDE_SOURCE}
        {checked ? ` on ${dayLabel(checked)}` : ""}; prices may have changed.
      </p>
      {anywhere && (
        <form
          action={catering ? "/catering" : "/kitchens"}
          className="mt-4 flex max-w-md flex-wrap items-end gap-3"
        >
          <div className="min-w-48 flex-1">
            <label htmlFor="outside-city" className="mb-1 block text-sm font-semibold">
              Show the ones that deliver to
            </label>
            <Select id="outside-city" name="city" required defaultValue="">
              <CityOptions placeholder="Pick your city" cities={cities} />
            </Select>
          </div>
          <Button type="submit" variant="secondary">
            Show
          </Button>
        </form>
      )}
      {note && (
        <p role="status" className="mt-4 rounded-xl bg-brand-soft p-4">
          {note}
          {done === "saved" && (
            <>
              {" "}
              <Link
                href="/account#saved-kitchens"
                className="font-semibold text-brand underline-offset-4 hover:underline"
              >
                See saved kitchens
              </Link>
            </>
          )}
        </p>
      )}
      <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {(showAll || !doneKitchen || shown.some((k) => k.id === doneKitchen)
          ? shown
          : [...shown, ...here.filter((k) => k.id === doneKitchen)]
        ).map((k) => (
          <li key={k.id} className="flex">
            <OutsideKitchenCard
              kitchen={k}
              signedIn={signedIn}
              waiting={waiting.get(k.id)}
              place={place}
              saved={marks.get(k.id)?.saved}
              requested={marks.get(k.id)?.requested}
              back={back}
            />
          </li>
        ))}
      </ul>
      {!showAll && here.length > FIRST && (
        <p className="mt-5">
          <Link
            href={`${back}${back.includes("?") ? "&" : "?"}outside=all#outside-heading`}
            className="font-semibold text-brand underline-offset-4 hover:underline"
          >
            Show all {here.length} kitchens not on Tiffin Picks yet
          </Link>
        </p>
      )}
    </section>
  );
}

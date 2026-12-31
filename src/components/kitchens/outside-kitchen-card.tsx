import { Button } from "@/components/ui/button";
import { andList } from "@/lib/marketplace/listing";
import { fromPrice, planLabel, type OutsideKitchen } from "@/lib/outside/kitchens";
import { AskButton } from "@/components/kitchens/ask-button";
import { askedText, askTown, type Asked } from "@/lib/outside/asked";
import { removeOutsideKitchen, saveOutsideKitchen } from "@/server/actions/outside-kitchens";

/**
 * A kitchen not on Tiffin Picks yet (founder, 2026-12-31). Its own words only: no photos, no Order button and never
 * "permit checked". Save posts a form (signed out, it leads to sign-in and back); "Ask them to join" adds to the count
 * we share with Clever Puffin's Tiffin Finder, shown from 1 person on.
 */
export function OutsideKitchenCard({
  kitchen: k,
  waiting,
  place,
  signedIn,
  saved = false,
  requested = false,
  back,
  headingLevel = 3,
}: {
  kitchen: Pick<
    OutsideKitchen,
    "id" | "name" | "town" | "delivers_to" | "phone" | "website" | "delivery_note" | "plans"
  >;
  /** Signed out, the phone and website are left out of the page (founder, 2026-12-31: "Phone and website need
   * sign in"); a sign-in link takes their place. */
  signedIn: boolean;
  /** The shared people-waiting count for this kitchen. */
  waiting?: Asked;
  /** Where the visitor is looking, sent with "Ask them to join". */
  place?: string | null;
  saved?: boolean;
  requested?: boolean;
  /** The page to come back to after a button (an /account, /kitchens or /save path). */
  back: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = `h${headingLevel}` as const;
  const price = fromPrice(k.plans);
  const asked = askedText(waiting);
  const others = k.delivers_to.filter((t) => t !== k.town);
  return (
    <article id={`outside-${k.id}`} className="flex w-full flex-col rounded-2xl border border-line p-5">
      <p className="text-sm font-semibold text-muted">Not on Tiffin Picks yet</p>
      <Heading className="mt-1 text-lg font-bold">{k.name}</Heading>
      <p className="mt-1 text-sm text-muted">
        {k.town ? `Based in ${k.town}. ` : ""}
        {others.length
          ? `Delivers to ${andList(others.slice(0, 6))}${others.length > 6 ? " and more" : ""}.`
          : ""}
      </p>
      {price && <p className="mt-3 font-semibold">{price}</p>}
      {k.plans.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-sm text-muted">
          {k.plans.slice(0, 3).map((p, i) => (
            <li key={i}>{planLabel(p)}</li>
          ))}
          {k.plans.length > 3 && <li>and {k.plans.length - 3} more on their website</li>}
        </ul>
      )}
      {k.delivery_note && <p className="mt-2 text-sm">{k.delivery_note}</p>}
      {signedIn ? (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {k.phone && (
            <a
              href={`tel:+1${k.phone.replace(/-/g, "")}`}
              className="font-semibold text-brand underline-offset-4 hover:underline"
            >
              Call {k.phone}
            </a>
          )}
          {k.website && (
            <a
              href={k.website}
              rel="nofollow noopener noreferrer"
              target="_blank"
              className="font-semibold text-brand underline-offset-4 hover:underline"
            >
              Their website<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </p>
      ) : (
        (k.phone || k.website) && (
          <p className="mt-3 text-sm">
            <a
              href={`/account/login?next=${encodeURIComponent(back)}`}
              className="font-semibold text-brand underline-offset-4 hover:underline"
            >
              Sign in to see their phone and website
            </a>
            <span className="block text-muted">New here? The same email code signs you up.</span>
          </p>
        )
      )}
      {asked && <p className="mt-3 text-sm text-muted">{asked}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <AskButton kitchen={k.id} town={askTown(place ?? k.town)} back={back} asked={requested} />
        <form action={saved ? removeOutsideKitchen : saveOutsideKitchen}>
          <input type="hidden" name="kitchen" value={k.id} />
          <input type="hidden" name="back" value={back} />
          <Button type="submit" variant="secondary" className="min-h-10 px-4 text-sm">
            {saved ? "Remove from saved" : "Save"}
          </Button>
        </form>
      </div>
    </article>
  );
}

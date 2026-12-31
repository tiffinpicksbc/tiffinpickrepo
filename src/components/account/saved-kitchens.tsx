import Link from "next/link";
import { OutsideKitchenCard } from "@/components/kitchens/outside-kitchen-card";
import { Button } from "@/components/ui/button";
import { PRICE_ALERT_CONSENT, type OutsidePlan } from "@/lib/outside/kitchens";
import { sharedAsked } from "@/server/outside/asked";
import { removeOutsideKitchen, setPriceAlerts } from "@/server/actions/outside-kitchens";
import type { createSessionClient } from "@/server/supabase/session";

type Supabase = Awaited<ReturnType<typeof createSessionClient>>;

const ALERT_NOTES: Record<string, string> = {
  on: "Price alerts are on. We'll email you when a kitchen you saved changes its prices.",
  off: "Price alerts are off.",
  error: "That didn't save. Please try again.",
};

/** Kitchens not on Tiffin Picks yet that the customer saved, and the price-alert tick box (CASL: starts unticked). */
const DONE: Record<string, string> = {
  removed: "Removed from your saved kitchens.",
  asked: "Thanks. We'll let them know people want to order from them on Tiffin Picks.",
  error: "Sorry, that didn't work. Please try again.",
};

export async function SavedKitchens({
  supabase,
  alerts,
  done,
}: {
  supabase: Supabase;
  alerts?: string;
  done?: string;
}) {
  const [{ data: saved }, { data: alert }, waiting] = await Promise.all([
    supabase.rpc("my_saved_kitchens"),
    supabase.from("price_alerts").select("stopped_at").maybeSingle(),
    sharedAsked(),
  ]);
  const kitchens = saved ?? [];
  const on = !!alert && !alert.stopped_at;
  const note = alerts ? ALERT_NOTES[alerts] : undefined;
  const doneNote = done ? DONE[done] : undefined;
  return (
    <section id="saved-kitchens" aria-labelledby="saved-heading" className="mt-12 border-t border-line pt-8">
      <h2 id="saved-heading" className="text-xl font-bold">
        Saved kitchens
      </h2>
      {doneNote && (
        <p role="status" className="mt-4 rounded-xl bg-brand-soft p-4">
          {doneNote}
        </p>
      )}
      {kitchens.length === 0 ? (
        <p className="mt-2 text-muted">
          Kitchens that aren&apos;t on Tiffin Picks yet show under{" "}
          <Link href="/kitchens" className="font-semibold text-brand underline-offset-4 hover:underline">
            Kitchens
          </Link>{" "}
          for your city. Save one to keep its phone, website and prices here.
        </p>
      ) : (
        <>
          <p className="mt-2 text-muted">
            These kitchens aren&apos;t on Tiffin Picks yet, so you order from them directly. Our team
            hasn&apos;t checked their permits.
          </p>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2">
            {kitchens.map((k) => (
              <li key={k.id} className="flex">
                {k.gone ? (
                  <article className="flex w-full flex-col rounded-2xl border border-dashed border-line p-5">
                    <h3 className="text-lg font-bold">{k.name}</h3>
                    <p className="mt-1 text-sm text-muted">
                      No longer on the list we use, so we can&apos;t show its details.
                    </p>
                    <form action={removeOutsideKitchen} className="mt-auto pt-4">
                      <input type="hidden" name="kitchen" value={k.id} />
                      <input type="hidden" name="back" value="/account" />
                      <Button type="submit" variant="secondary" className="min-h-10 px-4 text-sm">
                        Remove from saved
                      </Button>
                    </form>
                  </article>
                ) : (
                  <OutsideKitchenCard
                    signedIn
                    kitchen={{ ...k, plans: k.plans as unknown as OutsidePlan[] }}
                    waiting={waiting.get(k.id)}
                    saved
                    requested={k.requested}
                    back="/account"
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {note && (
        <p role="status" className="mt-5 rounded-xl bg-brand-soft p-4">
          {note}
        </p>
      )}
      <form action={setPriceAlerts} className="mt-5 space-y-3">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="alerts"
            defaultChecked={on}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <span>{PRICE_ALERT_CONSENT}</span>
        </label>
        <Button type="submit" variant="secondary" className="min-h-10 px-4 text-sm">
          Save email choice
        </Button>
      </form>
    </section>
  );
}

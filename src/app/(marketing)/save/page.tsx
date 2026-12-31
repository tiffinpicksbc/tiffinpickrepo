import type { Metadata } from "next";
import Link from "next/link";
import { OutsideKitchenCard } from "@/components/kitchens/outside-kitchen-card";
import { ButtonLink } from "@/components/ui/button";
import { logError } from "@/lib/log";
import { outsideKitchenId, OUTSIDE_SOURCE } from "@/lib/outside/kitchens";
import { sharedAsked } from "@/server/outside/asked";
import { myOutsideMarks, outsideKitchen } from "@/server/outside/read";
import { createSessionClient } from "@/server/supabase/session";

export const metadata: Metadata = { title: "Save a kitchen", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const DONE: Record<string, string> = {
  removed: "Removed from your saved kitchens.",
  asked: "Thanks. We'll let them know people want to order from them on Tiffin Picks.",
  error: "Sorry, that didn't work. Please try again.",
};

/**
 * The link Clever Puffin's Tiffin Finder uses to save a kitchen: /save?kitchen=<their id> (founder, 2026-12-31).
 * Only kitchens on our copy of their list. Signed in, opening it saves the kitchen; signed out, it asks them to sign
 * in and comes back here. "Ask them to join" stays a button.
 */
export default async function SavePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const id = outsideKitchenId.safeParse(params.kitchen);
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const done = typeof params.done === "string" ? params.done : undefined;
  // "Ask them to join" pressed while signed out comes back here with ask=1 after sign-in. Unknown kitchens are
  // refused by the functions themselves.
  const ask = params.ask === "1";
  if (id.success && user && !done) {
    const { error } = await supabase.rpc("save_outside_kitchen", { p_id: id.data, p_saved: true });
    if (error && error.code !== "P0002") logError("save_outside_kitchen failed", { code: error.code });
    if (ask && !error) {
      const { error: askError } = await supabase.rpc("request_outside_kitchen", { p_id: id.data });
      if (askError) logError("request_outside_kitchen failed", { code: askError.code });
    }
  }
  const kitchen = id.success ? await outsideKitchen(id.data) : null;
  if (!id.success || !kitchen) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-3xl font-bold tracking-tight">We don&apos;t know that kitchen</h1>
        <p className="mt-4 text-lg text-muted">
          The link may be old, or the kitchen is no longer on {OUTSIDE_SOURCE}.
        </p>
        <ButtonLink href="/kitchens" className="mt-6">
          Find kitchens near you
        </ButtonLink>
      </div>
    );
  }

  const here = `/save?kitchen=${kitchen.id}`;
  const [{ marks }, waiting] = await Promise.all([
    user ? myOutsideMarks() : { marks: new Map<string, { saved: boolean; requested: boolean }>() },
    sharedAsked(),
  ]);
  const mark = marks.get(kitchen.id);
  const note = done
    ? DONE[done]
    : mark?.saved
      ? `Saved. ${kitchen.name} is in your saved kitchens.${ask && mark.requested ? " Thanks for asking them to join." : ""}`
      : null;

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">
        {user ? "Your saved kitchen" : "Save this kitchen"}
      </h1>
      {note && (
        <p role="status" className="mt-4 rounded-xl bg-brand-soft p-4">
          {note}
        </p>
      )}
      {!user && (
        <div className="mt-4 space-y-4">
          <p className="text-lg text-muted">
            Sign in to save {kitchen.name} to your Tiffin Picks account and see its phone number and website.
            New here? The same email code signs you up.
          </p>
          <ButtonLink href={`/account/login?next=${encodeURIComponent(here)}`}>Sign in to save</ButtonLink>
        </div>
      )}
      <div className="mt-6">
        <OutsideKitchenCard
          kitchen={kitchen}
          signedIn={Boolean(user)}
          waiting={waiting.get(kitchen.id)}
          saved={mark?.saved}
          requested={mark?.requested}
          back={here}
          headingLevel={2}
        />
      </div>
      <p className="mt-4 text-sm text-muted">
        {kitchen.name} hasn&apos;t joined Tiffin Picks, so you can&apos;t order it here and our team
        hasn&apos;t checked its permit. Details are from its own website, read by {OUTSIDE_SOURCE}.
      </p>
      {user && (
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
          <Link
            href="/account#saved-kitchens"
            className="font-semibold text-brand underline-offset-4 hover:underline"
          >
            All your saved kitchens
          </Link>
          <Link href="/kitchens" className="font-semibold text-brand underline-offset-4 hover:underline">
            Kitchens you can order from
          </Link>
        </p>
      )}
    </div>
  );
}

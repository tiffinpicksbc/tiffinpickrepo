import type { Metadata } from "next";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { InviteLink } from "@/components/account/invite-link";
import { SavedKitchens } from "@/components/account/saved-kitchens";
import { CREDIT_OFFER_TERMS, creditLine, earnCreditText, referralText } from "@/lib/marketplace/credits";
import { site } from "@/lib/site";
import { orderStatusLabel } from "@/lib/marketplace/orders";
import { CATERING_REQUEST_STATUS_LABELS } from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { requireCustomer } from "@/server/account/auth";
import { signOutCustomer } from "@/server/actions/account-auth";
import { answerKitchenClaim } from "@/server/actions/customer-source";
import { creditRules } from "@/server/kitchens";

export const metadata: Metadata = { title: "My orders", robots: { index: false, follow: false } };

const dateLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const CLAIM_NOTES: Record<string, string> = {
  answered: "Thanks for answering.",
  failed: "That didn't save. Please try again.",
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, user } = await requireCustomer();
  const { claim, alerts, done } = await searchParams;
  const claimNote = typeof claim === "string" ? CLAIM_NOTES[claim] : undefined;
  const { data } = await supabase.rpc("my_orders");
  const orders = data ?? [];
  const [{ data: credits }, rules, { data: referral }, { data: claims }] = await Promise.all([
    supabase.rpc("my_credits"),
    creditRules(),
    supabase.rpc("my_referrals").maybeSingle(),
    supabase.rpc("my_kitchen_claims"),
  ]);
  const earnText = earnCreditText(rules);
  const inviteText = referralText(rules);
  const { data: catering } = await supabase
    .from("catering_requests")
    .select("id, code, guests, event_on, status")
    .order("event_on", { ascending: false })
    .limit(20);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My orders</h1>
          <p className="mt-1 text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <form action={signOutCustomer}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
      </div>

      {claimNote && (
        <p role="status" className="mt-6 rounded-xl bg-brand-soft p-4">
          {claimNote}
        </p>
      )}
      {(claims ?? []).map((c) => (
        <section
          key={c.vendor_id}
          aria-label={`Question from ${c.business_name}`}
          className="mt-6 rounded-2xl border border-line bg-surface p-5"
        >
          <p className="font-semibold">
            {c.business_name} says you were already their customer before you found them on Tiffin Picks. Is
            that right?
          </p>
          <p className="mt-1 text-sm text-muted">
            Your plan prices stay the same either way. If you say yes, your next orders from this kitchen
            don&apos;t earn Tiffin Picks thank-you credits.
          </p>
          <form action={answerKitchenClaim} className="mt-3 flex flex-wrap gap-3">
            <input type="hidden" name="vendorId" value={c.vendor_id} />
            <Button type="submit" name="answer" value="yes">
              Yes, I was their customer
            </Button>
            <Button type="submit" name="answer" value="no" variant="secondary">
              No
            </Button>
          </form>
        </section>
      ))}

      {orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line p-6 text-center">
          <p className="font-semibold">No orders yet</p>
          <p className="mt-1 text-muted">Find a kitchen that delivers to you and pick a plan.</p>
          <ButtonLink href="/kitchens" className="mt-4">
            Browse kitchens
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/account/orders/${o.id}`}
                className="block rounded-2xl border border-line p-4 hover:border-ink sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">{o.kitchen_name}</span>
                  <span className="text-sm text-muted">{o.code}</span>
                </div>
                <p className="mt-1 text-sm">
                  {o.plan_name} · {o.meals} {o.meals === 1 ? "meal" : "meals"} · {formatCents(o.total_cents)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {orderStatusLabel(o.status)}
                  {o.next_delivery && ` · Next meal ${dateLabel(o.next_delivery)}`}
                  {Number(o.meals_left) > 0 && ` · ${o.meals_left} left`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {((credits ?? []).length > 0 || earnText) && (
        <section aria-labelledby="credits-heading" className="mt-12 border-t border-line pt-8">
          <h2 id="credits-heading" className="text-xl font-bold">
            Your credits
          </h2>
          {earnText && <p className="mt-2 text-muted">{earnText}</p>}
          {(credits ?? []).length > 0 && (
            <ul className="mt-4 space-y-3">
              {(credits ?? []).map((c) => {
                const line = creditLine(c);
                return (
                  <li
                    key={c.id}
                    className={`rounded-xl border p-4 ${line.ready ? "border-brand bg-brand-soft" : "border-line"}`}
                  >
                    <span className="block font-semibold">{line.title}</span>
                    <span className="mt-1 block text-sm text-muted">{line.status}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-sm text-muted">
            Credits come off automatically at checkout and are paid by Tiffin Picks, not the kitchen.{" "}
            {CREDIT_OFFER_TERMS}
          </p>
        </section>
      )}

      {inviteText && referral && (
        <section aria-labelledby="invite-heading" className="mt-12 border-t border-line pt-8">
          <h2 id="invite-heading" className="text-xl font-bold">
            Invite a friend
          </h2>
          <p className="mt-2 text-muted">
            Send your link to a friend. When they sign up through it: {inviteText}
          </p>
          <p className="mt-4">
            Your invite code: <strong className="font-mono text-lg tracking-wider">{referral.code}</strong>
            <span className="block text-sm text-muted">
              Only yours. Friends can open your link below, or type the code when they sign up.
            </span>
          </p>
          <InviteLink url={`${site.url}/r/${referral.code}`} />
          <p className="mt-2 text-xs text-muted">{CREDIT_OFFER_TERMS}</p>
          {referral.joined > 0 && (
            <p className="mt-1 text-sm">
              {referral.joined} {referral.joined === 1 ? "friend has" : "friends have"} joined through your
              link
              {referral.rewarded > 0 && `, ${referral.rewarded} earned you a credit`}.
            </p>
          )}
        </section>
      )}

      <SavedKitchens
        supabase={supabase}
        alerts={typeof alerts === "string" ? alerts : undefined}
        done={typeof done === "string" ? done : undefined}
      />

      <section aria-labelledby="catering-heading" className="mt-12 border-t border-line pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="catering-heading" className="text-xl font-bold">
            Catering
          </h2>
          <ButtonLink href="/account/catering/new" variant="secondary">
            Ask for catering quotes
          </ButtonLink>
        </div>
        {(catering ?? []).length === 0 ? (
          <p className="mt-2 text-muted">
            Hosting 10 or more? Local kitchens can quote for your party, puja or office lunch.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {(catering ?? []).map((c) => (
              <li key={c.id}>
                <Link
                  href={`/account/catering/${c.id}`}
                  className="block rounded-2xl border border-line p-4 hover:border-ink"
                >
                  <span className="font-semibold">
                    {c.guests} guests on {dateLabel(c.event_on)}
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {CATERING_REQUEST_STATUS_LABELS[c.status]}, request {c.code}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-12 border-t border-line pt-6 text-sm text-muted">
        Want to leave?{" "}
        <Link href="/account/delete" className="font-semibold underline">
          Delete my account
        </Link>
      </p>
    </div>
  );
}

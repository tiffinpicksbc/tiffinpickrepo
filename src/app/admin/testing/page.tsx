import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { shortCityLabel } from "@/lib/constants/cities";
import { vendorStatusLabel } from "@/lib/marketplace/vendor-status";
import { requireAdmin } from "@/server/admin/auth";
import { stripeReady } from "@/server/stripe/client";

export const metadata: Metadata = { title: "Testing" };

export default function TestingPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Testing />
    </Suspense>
  );
}

/** name+tag@domain: most mail services, Gmail included, deliver it to name@domain. */
const alias = (email: string, tag: string) => {
  const [name, domain] = email.split("@");
  return domain ? `${name.split("+")[0]}+${tag}@${domain}` : email;
};

const linkClass = "font-semibold text-brand underline";

async function Testing() {
  const { supabase, user } = await requireAdmin();
  const [{ data: kitchens }, { data: cities }] = await Promise.all([
    supabase
      .from("vendors")
      .select("id, business_name, slug, status, payouts_enabled, leaving_on")
      .eq("is_test", true)
      .order("created_at"),
    supabase.from("service_cities").select("city").eq("orders_open", true),
  ]);
  const stripe = stripeReady();
  const kitchenEmail = alias(user.email ?? "", "kitchen");
  const customerEmail = alias(user.email ?? "", "customer");
  const ready = [
    { ok: stripe, text: stripe ? "Stripe test keys are set." : "Stripe test keys aren't set yet." },
    {
      ok: (cities ?? []).length > 0,
      text: (cities ?? []).length
        ? `Ordering is open in ${(cities ?? []).map((c) => shortCityLabel(c.city)).join(", ")}.`
        : "No city is open for ordering yet.",
    },
    {
      ok: (kitchens ?? []).some((k) => k.status === "approved" && k.payouts_enabled),
      text: (kitchens ?? []).length ? "You have a test kitchen." : "No test kitchen yet.",
    },
  ];

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Testing</h1>
        <p className="mt-1 text-muted">
          Try every flow on the live site as a kitchen and as a customer. A test kitchen works like a real one
          but never shows in browse or search, and every payment is in Stripe&apos;s test mode, so no real
          money moves.
        </p>
      </div>

      <section aria-labelledby="ready-heading" className="rounded-2xl border border-line bg-surface p-5">
        <h2 id="ready-heading" className="text-xl font-bold">
          Ready to test?
        </h2>
        <ul className="mt-3 space-y-2">
          {ready.map((r) => (
            <li key={r.text}>
              <span className={r.ok ? "font-semibold text-brand" : "font-semibold text-danger"}>
                {r.ok ? "Yes" : "Not yet"}
              </span>
              : {r.text}
            </li>
          ))}
        </ul>
        {!stripe && (
          <p className="mt-3 text-sm">
            Kitchens go live and customers pay only once the Stripe sandbox keys are set in Cloudflare. Until
            then you can test signing up a kitchen, its documents, your review, menus and plans, and a
            customer account.
          </p>
        )}
      </section>

      <section aria-labelledby="accounts-heading" className="rounded-2xl border border-line bg-surface p-5">
        <h2 id="accounts-heading" className="text-xl font-bold">
          Your two test accounts
        </h2>
        <p className="mt-2">
          Use these addresses. Sign-in links for both arrive in your own inbox, because mail services ignore
          the part after the +. Use a private window (or a second browser) for one of them, so you can be both
          at once.
        </p>
        <dl className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr]">
          <dt className="font-semibold">Kitchen</dt>
          <dd>
            <code>{kitchenEmail}</code>, sign in at{" "}
            <Link href="/kitchen/login" className={linkClass}>
              tiffinpicks.ca/kitchen/login
            </Link>
          </dd>
          <dt className="font-semibold">Customer</dt>
          <dd>
            <code>{customerEmail}</code>, sign in at{" "}
            <Link href="/account/login" className={linkClass}>
              tiffinpicks.ca/account/login
            </Link>
          </dd>
        </dl>
      </section>

      <section aria-labelledby="kitchens-heading" className="rounded-2xl border border-line bg-surface p-5">
        <h2 id="kitchens-heading" className="text-xl font-bold">
          Test kitchens
        </h2>
        {(kitchens ?? []).length === 0 ? (
          <p className="mt-2 text-muted">None yet. Follow steps 1 and 2 below.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {(kitchens ?? []).map((k) => (
              <li key={k.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link href={`/admin/kitchens/${k.id}`} className={linkClass}>
                  {k.business_name}
                </Link>
                <span className="text-sm text-muted">
                  {vendorStatusLabel(k.status)}, {k.payouts_enabled ? "payouts set up" : "payouts not set up"}
                  {k.leaving_on && `, leaving ${k.leaving_on}`}.{" "}
                  <Link href={`/kitchens/${k.slug}`} className={linkClass}>
                    Customer page
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="steps-heading" className="rounded-2xl border border-line bg-surface p-5">
        <h2 id="steps-heading" className="text-xl font-bold">
          Steps
        </h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li>
            <strong>Kitchen signs up.</strong> In a private window, sign in as <code>{kitchenEmail}</code>.
            Create the kitchen, upload any photo as the permit and the FOODSAFE certificate, accept the
            agreement and send it for review.
          </li>
          <li>
            <strong>You approve it.</strong> Here in{" "}
            <Link href="/admin/kitchens" className={linkClass}>
              Kitchens
            </Link>
            , open it, accept both documents (any expiry date a few months out), approve it, then press{" "}
            <em>Mark as test kitchen</em>.
          </li>
          <li>
            <strong>Kitchen sets up.</strong> As the kitchen: <em>Get paid</em> (Stripe&apos;s test
            onboarding; use the test values Stripe offers on each screen), then add a dish, a plan, delivery
            cities and days.
          </li>
          <li>
            <strong>Open a city.</strong> In{" "}
            <Link href="/admin/cities" className={linkClass}>
              Cities
            </Link>
            , open the kitchen&apos;s city. Test kitchens are hidden, so the public still sees no kitchens to
            order from.
          </li>
          <li>
            <strong>Customer orders.</strong> In the other window, sign in as <code>{customerEmail}</code>,
            open the test kitchen&apos;s customer page (link above) and order a plan. Pay with the card 4242
            4242 4242 4242, any future expiry date and any CVC.
          </li>
          <li>
            <strong>Kitchen delivers.</strong> As the kitchen: accept the order in Orders, then send meals out
            and mark them delivered in Deliveries. As the customer: watch the order page, skip a meal, report
            a problem, leave a review. As the kitchen: answer the problem in Problems.
          </li>
          <li>
            <strong>Catering.</strong> As the kitchen, switch catering on in Catering. As the customer, ask
            for catering in the open city at least 3 days out. As the kitchen, send a quote; as the customer,
            accept and pay.
          </li>
          <li>
            <strong>Money.</strong> Check{" "}
            <Link href="/admin/payouts" className={linkClass}>
              Payouts
            </Link>{" "}
            and the kitchen&apos;s Earnings. Stripe&apos;s test dashboard shows the same payments.
          </li>
        </ol>
      </section>
    </div>
  );
}

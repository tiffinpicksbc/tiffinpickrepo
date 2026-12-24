import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoNotice } from "@/components/demo/demo-chrome";
import { PrintButton } from "@/components/receipt/print-button";
import { ReceiptDocument } from "@/components/receipt/receipt-document";
import { Button, ButtonLink } from "@/components/ui/button";
import { Stepper, type StepItem } from "@/components/ui/stepper";
import { shortCityLabel } from "@/lib/constants/cities";
import { DEMO_DELIVERY_FEE_CENTS, demoChoices, demoFirstDays, demoOrder } from "@/lib/demo/order";
import { findDemoKitchen, formatCad } from "@/lib/demo/kitchens";
import { firstDayLabel, planConfirmationEmail } from "@/lib/marketplace/order-email";
import { customerReceipt, receiptText } from "@/lib/marketplace/receipts";
import { site } from "@/lib/site";
import { orderRules } from "@/server/kitchens";

// The sample checkout (founder, 2026-12-24: "select and then pay and then sample receipt ... this is how the receipt
// will be sent to you"). Plan, then pay, then the receipt and its email, with the real receipt and email code.
// Nothing is stored, charged or emailed, and no card or address is asked for.

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ plan?: string; step?: string; first?: string }>;

export const metadata: Metadata = { title: "Demo checkout", robots: { index: false, follow: false } };

export default async function DemoOrderPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const kitchen = findDemoKitchen((await params).slug);
  if (!kitchen) notFound();
  const q = await searchParams;
  const choice = demoChoices(kitchen).find((c) => c.key === q.plan) ?? demoChoices(kitchen)[0];
  const now = new Date();
  const days = demoFirstDays(kitchen, now);
  const first = days.includes(q.first ?? "") ? q.first! : days[0];
  const paid = q.step === "receipt";
  const order = demoOrder(kitchen, choice, now);
  const back = `/demo/kitchens/${kitchen.slug}`;

  const steps: StepItem[] = [
    { label: "Plan", state: "done", href: `${back}#plans-heading` },
    {
      label: "Pay",
      state: paid ? "done" : "current",
      href: `${back}/order?plan=${choice.key}&first=${first}`,
    },
    { label: "Receipt", state: paid ? "current" : "upcoming" },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 pt-6 pb-28">
      <Link href={back} className="text-sm font-semibold text-brand hover:underline">
        ← {kitchen.name}
      </Link>
      <DemoNotice className="mt-4" />
      <div className="mt-6">
        <Stepper steps={steps} label="Sample order" />
      </div>
      {paid ? (
        <Receipt kitchenSlug={kitchen.slug} order={order} first={first} />
      ) : (
        <section aria-labelledby="pay-heading" className="mt-8">
          <h1 id="pay-heading" className="text-2xl font-bold">
            Check out (demo)
          </h1>
          <p className="mt-1 text-muted">
            {choice.name} from {kitchen.name}, {choice.meals} {choice.meals === 1 ? "meal" : "meals"}.
          </p>
          <form action={`${back}/order`} method="get" className="mt-6 space-y-6">
            <input type="hidden" name="plan" value={choice.key} />
            <input type="hidden" name="step" value="receipt" />
            <fieldset className="rounded-2xl border border-line p-4">
              <legend className="px-1 font-semibold">First meal</legend>
              <p className="text-sm text-muted">
                {kitchen.name} delivers {kitchen.days}. Order by {kitchen.orderBy}.
              </p>
              <div className="mt-3 space-y-2">
                {days.map((d) => (
                  <label key={d} className="flex items-center gap-3 rounded-xl border border-line p-3">
                    <input
                      type="radio"
                      name="first"
                      value={d}
                      defaultChecked={d === first}
                      className="size-4"
                    />
                    {firstDayLabel(d)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="rounded-2xl border border-line p-4">
              <h2 className="font-semibold">Delivery address</h2>
              <p className="mt-1 text-sm text-muted">
                A sample address in {shortCityLabel(kitchen.city)}. On a real order you type your own address
                and phone, and the kitchen delivers there.
              </p>
            </div>
            <div className="rounded-2xl border border-line p-4">
              <h2 className="font-semibold">You pay</h2>
              <dl className="mt-3 space-y-2">
                <div className="flex justify-between">
                  <dt>{choice.name}</dt>
                  <dd className="tabular-nums">{formatCad(order.subtotal_cents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Delivery ({formatCad(DEMO_DELIVERY_FEE_CENTS)} a meal, set by the kitchen)</dt>
                  <dd className="tabular-nums">{formatCad(order.delivery_fee_cents)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2 text-lg font-bold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{formatCad(order.total_cents)}</dd>
                </div>
              </dl>
            </div>
            <div>
              <Button type="submit" className="w-full">
                Pay {formatCad(order.total_cents)} (demo)
              </Button>
              <p className="mt-2 text-sm text-muted">
                No card needed: nothing is charged. On a real order this button opens Stripe&apos;s secure
                payment page, where you enter your card.
              </p>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

async function Receipt({
  kitchenSlug,
  order,
  first,
}: {
  kitchenSlug: string;
  order: ReturnType<typeof demoOrder>;
  first: string;
}) {
  const receipt = customerReceipt(order);
  const email = planConfirmationEmail({
    code: order.code,
    kitchen: order.kitchen_name,
    planName: order.plan_name,
    meals: order.meals,
    totalCents: order.total_cents,
    firstDay: firstDayLabel(first),
    orderUrl: `${site.url}/account/orders/…`,
    changeCutoffHours: (await orderRules()).change_cutoff_hours,
    receipt: receiptText(receipt),
  });
  return (
    <>
      <section aria-labelledby="paid-heading" className="mt-8">
        <h1 id="paid-heading" role="status" className="text-2xl font-bold">
          Paid (demo). Your sample order is in.
        </h1>
        <p className="mt-2 text-muted">
          On a real order, {order.kitchen_name} now confirms it, usually within a day, and your first meal
          comes on {firstDayLabel(first)}. If the kitchen can&apos;t take it, you get a full refund.
        </p>
      </section>

      <section aria-labelledby="receipt-heading" className="mt-8">
        <h2 id="receipt-heading" className="text-xl font-bold">
          Your receipt
        </h2>
        <p className="mt-1 text-sm text-muted">
          Real orders keep it on the order page, where you can print it or save it as a PDF.
        </p>
        <ReceiptDocument receipt={receipt} sample className="mt-4" />
        <div className="mt-4">
          <PrintButton />
        </div>
      </section>

      <section aria-labelledby="email-heading" className="mt-10">
        <h2 id="email-heading" className="text-xl font-bold">
          The email you&apos;d get
        </h2>
        <p className="mt-1 text-sm text-muted">
          This is how the receipt is sent to you once you pay. In the demo nothing is sent.
        </p>
        <article
          aria-label="Sample order email"
          className="mt-4 overflow-hidden rounded-2xl border border-line shadow-sm"
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b border-line bg-surface p-4 text-sm">
            <dt className="text-muted">From</dt>
            <dd>Tiffin Picks &lt;hello@tiffinpicks.ca&gt;</dd>
            <dt className="text-muted">To</dt>
            <dd>You</dd>
            <dt className="text-muted">Subject</dt>
            <dd className="font-semibold">{email.subject}</dd>
          </dl>
          <p className="p-4 text-sm whitespace-pre-line">{email.text}</p>
        </article>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/kitchens">See real kitchens</ButtonLink>
        <ButtonLink href={`/demo/kitchens/${kitchenSlug}#plans-heading`} variant="secondary">
          Try another plan
        </ButtonLink>
      </div>
    </>
  );
}

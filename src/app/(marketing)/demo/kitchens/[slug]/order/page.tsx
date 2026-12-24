import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoNotice } from "@/components/demo/demo-chrome";
import { ReceiptSection } from "@/components/receipt/receipt-section";
import { Button, ButtonLink } from "@/components/ui/button";
import { Stepper, type StepItem } from "@/components/ui/stepper";
import { shortCityLabel } from "@/lib/constants/cities";
import { DEMO_DELIVERY_FEE_CENTS, demoChoices, demoFirstDays, demoOrder } from "@/lib/demo/order";
import { findDemoKitchen, formatCad } from "@/lib/demo/kitchens";
import { firstDayLabel, orderConfirmedEmail, paymentReceivedEmail } from "@/lib/marketplace/order-email";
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
  const paid = q.step === "paid" || q.step === "accepted";
  const accepted = q.step === "accepted";
  const order = demoOrder(kitchen, choice, now);
  const back = `/demo/kitchens/${kitchen.slug}`;

  const steps: StepItem[] = [
    { label: "Plan", state: "done", href: `${back}#plans-heading` },
    {
      label: "Pay",
      state: paid ? "done" : "current",
      href: `${back}/order?plan=${choice.key}&first=${first}`,
    },
    { label: "Accepted", state: accepted ? "current" : "upcoming" },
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
      {accepted ? (
        <Accepted kitchenSlug={kitchen.slug} order={order} first={first} />
      ) : paid ? (
        <Waiting order={order} next={`${back}/order?plan=${choice.key}&first=${first}&step=accepted`} />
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
            <input type="hidden" name="step" value="paid" />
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

const orderUrl = `${site.url}/account/orders/…`;

/** Just paid: the card is charged, the kitchen hasn't accepted yet. */
function Waiting({ order, next }: { order: ReturnType<typeof demoOrder>; next: string }) {
  const email = paymentReceivedEmail({
    code: order.code,
    kitchen: order.kitchen_name,
    planName: order.plan_name,
    meals: order.meals,
    totalCents: order.total_cents,
    orderUrl,
  });
  return (
    <>
      <section aria-labelledby="paid-heading" className="mt-8">
        <h1 id="paid-heading" role="status" className="text-2xl font-bold">
          Paid (demo). Waiting for the kitchen to accept the order.
        </h1>
        <p className="mt-2 text-muted">
          On a real order, {order.kitchen_name} now accepts or declines it, usually within a day. If it
          can&apos;t take it, you get a full refund. We also email your receipt once it accepts.
        </p>
      </section>
      <section aria-labelledby="receipt-heading" className="mt-8">
        <h2 id="receipt-heading" className="text-xl font-bold">
          Your receipt
        </h2>
        <p className="mt-1 text-sm text-muted">
          Real orders keep it on the order page, where you can print it or save it as a PDF.
        </p>
        <ReceiptSection receipt={customerReceipt(order)} sample />
      </section>
      <SampleEmail
        heading="The email you'd get right after paying"
        note="It tells you the payment went through. In the demo nothing is sent."
        label="Sample payment email"
        email={email}
      />
      <div className="mt-8">
        <ButtonLink href={next} className="w-full sm:w-auto">
          See the kitchen accept it (demo)
        </ButtonLink>
      </div>
    </>
  );
}

/** The kitchen accepted: the confirmation, with the receipt. */
async function Accepted({
  kitchenSlug,
  order,
  first,
}: {
  kitchenSlug: string;
  order: ReturnType<typeof demoOrder>;
  first: string;
}) {
  const receipt = customerReceipt(order);
  const email = orderConfirmedEmail({
    code: order.code,
    kitchen: order.kitchen_name,
    planName: order.plan_name,
    meals: order.meals,
    firstDay: firstDayLabel(first),
    orderUrl,
    changeCutoffHours: (await orderRules()).change_cutoff_hours,
    receipt: receiptText(receipt),
  });
  return (
    <>
      <section aria-labelledby="accepted-heading" className="mt-8">
        <h1 id="accepted-heading" role="status" className="text-2xl font-bold">
          {order.kitchen_name} accepted your sample order.
        </h1>
        <p className="mt-2 text-muted">
          Your first meal comes on {firstDayLabel(first)}. On a real order, this is when the confirmation and
          your receipt are emailed to you.
        </p>
      </section>

      <SampleEmail
        heading="The email you'd get when the kitchen accepts"
        note="This is how the receipt is sent to you. In the demo nothing is sent."
        label="Sample order email"
        email={email}
      />

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/kitchens">See real kitchens</ButtonLink>
        <ButtonLink href={`/demo/kitchens/${kitchenSlug}#plans-heading`} variant="secondary">
          Try another plan
        </ButtonLink>
      </div>
    </>
  );
}

function SampleEmail({
  heading,
  note,
  label,
  email,
}: {
  heading: string;
  note: string;
  label: string;
  email: { subject: string; text: string };
}) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold">{heading}</h2>
      <p className="mt-1 text-sm text-muted">{note}</p>
      <article aria-label={label} className="mt-4 overflow-hidden rounded-2xl border border-line shadow-sm">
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
  );
}

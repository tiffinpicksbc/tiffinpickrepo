import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentUploadForm, KitchenDetailsForm, SubmitForReviewForm } from "@/components/kitchen/forms";
import { StripeOnboarding } from "@/components/kitchen/stripe-onboarding";
import { TermsWalkthrough } from "@/components/kitchen/terms-walkthrough";
import { Stepper, type StepItem } from "@/components/ui/stepper";
import { Button } from "@/components/ui/button";
import { cityOptions, healthAuthorityOf } from "@/server/cities";
import { describePayouts, describeProtections, formatBps } from "@/lib/marketplace/terms";
import { eventDateLabel } from "@/lib/validation/catering";
import { documentKindLabel, todayInVancouver } from "@/lib/validation/kitchen";
import { removeKitchenDocument } from "@/server/actions/kitchen";
import { signOutKitchen } from "@/server/actions/kitchen-auth";
import { myKitchen, requireKitchenUser } from "@/server/kitchen/auth";
import { serverEnv } from "@/server/env";
import { liveKitchen } from "@/server/kitchens";
import { stripeReady } from "@/server/stripe/client";

export const metadata: Metadata = { title: "Your kitchen" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function KitchenHome({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Portal searchParams={searchParams} />
    </Suspense>
  );
}

const dateLabel = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-CA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

type StepId = "details" | "documents" | "terms" | "review" | "payouts";

const STEP_LABELS: Record<StepId, string> = {
  details: "Your kitchen",
  documents: "Permit",
  terms: "Terms",
  review: "Review",
  payouts: "Get paid",
};

async function Portal({ searchParams }: { searchParams: SearchParams }) {
  const { payouts, step: stepParam } = await searchParams;
  const { supabase, user } = await requireKitchenUser();
  const [kitchen, cities] = await Promise.all([myKitchen(supabase, user.id), cityOptions()]);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {kitchen?.business_name ?? "Set up your kitchen"}
        </h1>
        <p className="mt-1 text-sm text-muted">Signed in as {user.email}</p>
      </div>
      <form action={signOutKitchen}>
        <Button variant="secondary" type="submit" className="min-h-11">
          Sign out
        </Button>
      </form>
    </div>
  );

  if (!kitchen) {
    return (
      <div className="space-y-8">
        {header}
        <Wizard
          steps={wizardSteps("details", { details: false })}
          title="Your kitchen"
          intro="Start with the basics. You can change these later."
        >
          <KitchenDetailsForm isNew cities={cities} />
        </Wizard>
      </div>
    );
  }

  const [{ data: docs }, { data: termsRows }, { data: termsAccepted }, { data: contracts }] =
    await Promise.all([
      supabase
        .from("vendor_documents")
        .select("id, kind, file_name, expires_on, status, review_note, storage_path, created_at")
        .eq("vendor_id", kitchen.id)
        .order("created_at", { ascending: false }),
      supabase.rpc("vendor_terms", { p_vendor: kitchen.id }),
      supabase.rpc("my_terms_accepted"),
      supabase
        .from("kitchen_contracts")
        .select("status")
        .eq("vendor_id", kitchen.id)
        .in("status", ["sent", "signed"]),
    ]);
  const contractToSign = (contracts ?? []).some((c) => c.status === "sent");
  const contractSigned = (contracts ?? []).some((c) => c.status === "signed");
  const documents = docs ?? [];
  const terms = termsRows?.[0];
  const links = new Map<string, string>();
  for (const d of documents) {
    const { data } = await supabase.storage.from("vendor-documents").createSignedUrl(d.storage_path, 300);
    if (data) links.set(d.id, data.signedUrl);
  }

  const has = (kind: string) => documents.some((d) => d.kind === kind && d.status !== "rejected");
  const docsDone = kitchen.is_test || (has("health_permit") && has("foodsafe"));
  const agreed = termsAccepted === true;
  const sent = kitchen.status === "submitted" || kitchen.status === "approved";
  const authority = await healthAuthorityOf(kitchen.base_city);

  const detailsForm = (
    <KitchenDetailsForm
      isNew={false}
      cities={cities}
      current={{
        businessName: kitchen.business_name,
        city: kitchen.base_city,
        phone: kitchen.phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3"),
        about: kitchen.about ?? "",
      }}
    />
  );
  const documentsPanel = (
    <Documents documents={documents} links={links} authorityName={authority?.name} isTest={kitchen.is_test} />
  );
  const walkthrough = terms ? (
    <TermsWalkthrough
      money={[
        `We keep ${formatBps(terms.commission_bps)} of the food price of each order. Your delivery fee is all yours.`,
        `${describePayouts(terms.payout_frequency, terms.payout_weekday)}, we pay what you've earned into your bank through Stripe.`,
        "Customers pay when they order, so you never chase money.",
      ]}
      newKitchen={describeProtections({
        reserveBps: terms.reserve_bps,
        newKitchenDays: terms.new_kitchen_days,
        firstPayoutDelayDays: terms.first_payout_delay_days,
        dailyOrderLimit: terms.new_kitchen_daily_order_limit,
      })}
    />
  ) : null;

  // Signing up: one step at a time. Approved kitchens see the portal home (and can reread their terms).
  const signingUp = ["draft", "rejected", "submitted"].includes(kitchen.status);
  const done: Record<StepId, boolean> = {
    details: true,
    documents: docsDone,
    terms: agreed,
    review: sent,
    payouts: kitchen.payouts_enabled && !kitchen.stripe_details_due,
  };
  const order: StepId[] = ["details", "documents", "terms", "review", "payouts"];
  const firstOpen = order.find((s) => !done[s] && (s !== "payouts" || sent)) ?? (sent ? "payouts" : "review");
  const asked =
    typeof stepParam === "string" && order.includes(stepParam as StepId) ? (stepParam as StepId) : null;
  // Get paid opens once the kitchen is sent for review; every other step can be revisited.
  const step: StepId = asked && (asked !== "payouts" || sent) ? asked : firstOpen;

  if (!signingUp && asked === "terms") {
    return (
      <div className="space-y-8">
        {header}
        <section
          aria-labelledby="terms-heading"
          className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="terms-heading" className="text-xl font-bold">
            Your terms
          </h2>
          <p className="mt-1 mb-5 text-muted">
            {agreed
              ? "You've agreed to these terms."
              : "Read each part and tap I agree. Customers can order from you once you've agreed."}
          </p>
          {walkthrough}
        </section>
        <Link href="/kitchen" className="font-semibold text-brand underline">
          ← Back to your kitchen
        </Link>
      </div>
    );
  }

  const [dishes, plans, zones, deliveryDays] = await Promise.all(
    (["menu_items", "plans", "vendor_zones", "vendor_delivery_days"] as const).map(async (table) => {
      let query = supabase
        .from(table)
        .select("vendor_id", { count: "exact", head: true })
        .eq("vendor_id", kitchen.id);
      if (table === "menu_items" || table === "plans") query = query.is("deleted_at", null);
      return (await query).count ?? 0;
    }),
  );

  const { count: newOrders } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", kitchen.id)
    .eq("status", "awaiting_kitchen");
  const { count: openProblems } = await supabase
    .from("issues")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", kitchen.id)
    .eq("status", "open");
  const listed = await liveKitchen(kitchen.slug);
  const missing = [
    kitchen.status !== "approved" && "approval from our team",
    !kitchen.payouts_enabled && "payouts set up with Stripe",
    !agreed && "your agreement to our terms",
    dishes === 0 && "a dish",
    plans === 0 && "an active plan",
    zones === 0 && "a delivery city",
    deliveryDays === 0 && "a delivery day",
  ].filter((x): x is string => !!x);
  const listing = (
    <section
      aria-labelledby="listing-heading"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="listing-heading" className="text-xl font-bold">
        Menu, plans and delivery
      </h2>
      {listed ? (
        <p className="mt-1 text-muted">
          Customers can see your kitchen at{" "}
          <Link
            href={`/kitchens/${kitchen.slug}`}
            className="font-semibold text-brand underline-offset-4 hover:underline"
          >
            tiffinpicks.ca/kitchens/{kitchen.slug}
          </Link>
          .
        </p>
      ) : (
        <p className="mt-1 text-muted">
          {missing.length > 0
            ? `Customers will see your kitchen once it has ${andList(missing)}.`
            : "Customers can't see your kitchen right now. Check that your permit is still current, or reply to any of our emails and we'll help."}
        </p>
      )}
      <LinkList
        items={[
          { href: "/kitchen/menu", label: "Menu", detail: count(dishes, "dish", "dishes") },
          { href: "/kitchen/plans", label: "Plans", detail: count(plans, "plan", "plans") },
          {
            href: "/kitchen/delivery",
            label: "Delivery",
            detail:
              zones && deliveryDays
                ? `${count(zones, "city", "cities")}, ${count(deliveryDays, "day", "days")} a week`
                : "Not set yet",
          },
        ]}
      />
    </section>
  );

  if (signingUp) {
    const steps = wizardSteps(step, done, sent);
    const index = order.indexOf(step);
    const back = index > 0 ? order[index - 1] : null;
    const next =
      index < order.length - 1 && (order[index + 1] !== "payouts" || sent) ? order[index + 1] : null;
    const nav = (
      <StepNav
        back={back}
        next={step === "terms" || step === "review" ? null : next}
        nextReady={done[step]}
      />
    );
    return (
      <div className="space-y-8">
        {header}
        <StatusBanner kitchen={kitchen} />
        {step === "details" && (
          <Wizard steps={steps} title="Your kitchen" intro="The basics customers and our team see.">
            {detailsForm}
            {nav}
          </Wizard>
        )}
        {step === "documents" && (
          <Wizard
            steps={steps}
            title="Permit and FOODSAFE"
            intro={
              kitchen.is_test
                ? "This is a test kitchen, so no documents are needed."
                : "Upload your health operating permit (with its expiry date) and the FOODSAFE Level 1 certificate of the owner or cook."
            }
          >
            {!kitchen.is_test && documentsPanel}
            {nav}
          </Wizard>
        )}
        {step === "terms" && (
          <Wizard
            steps={steps}
            title="Your terms"
            intro={
              agreed
                ? "You've agreed to these. Read them again any time."
                : "A few short parts. Read each one and tap I agree."
            }
          >
            {walkthrough}
            {nav}
          </Wizard>
        )}
        {step === "review" && (
          <Wizard
            steps={steps}
            title="Send for review"
            intro={
              sent
                ? "Sent. We check your documents, usually within two working days, and email you either way."
                : "We check your documents, usually within two working days, and email you either way."
            }
          >
            {!sent && <SubmitForReviewForm ready={docsDone && agreed} />}
            {nav}
          </Wizard>
        )}
        {step === "payouts" && (
          <Wizard steps={steps} title="Get paid">
            <GetPaid kitchen={kitchen} code={typeof payouts === "string" ? payouts : undefined} />
            {nav}
          </Wizard>
        )}
        {listing}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {header}
      <StatusBanner kitchen={kitchen} />
      {!agreed && (
        <div role="alert" className="rounded-2xl border border-turmeric bg-turmeric-soft p-5">
          {kitchen.agreement_accepted_at ? (
            <>
              <p className="font-semibold">Your terms changed.</p>
              <p className="mt-1">
                Customers can&apos;t order from you until you read and agree to them. Orders already placed
                carry on.
              </p>
            </>
          ) : (
            <p className="font-semibold">Read and agree to your terms.</p>
          )}
          <Link href="/kitchen?step=terms" className="mt-3 inline-block font-semibold text-brand underline">
            Read your terms
          </Link>
        </div>
      )}
      {contractToSign && (
        <div role="status" className="rounded-2xl bg-brand-soft p-5">
          <p className="font-semibold">Your agreement with Tiffin Picks is ready to sign.</p>
          <Link href="/kitchen/contract" className="mt-3 inline-block font-semibold text-brand underline">
            Read and sign it
          </Link>
        </div>
      )}
      {kitchen.leaving_on && (
        <p role="status" className="rounded-xl border border-line bg-surface p-4">
          You&apos;re leaving Tiffin Picks. Your last delivery day is {eventDateLabel(kitchen.leaving_on)}.{" "}
          <Link href="/kitchen/leave" className="font-semibold text-brand underline">
            What happens now
          </Link>
        </p>
      )}

      {terms && (
        <YourTerms
          terms={terms}
          acceptedOn={agreed ? kitchen.agreement_accepted_at : null}
          signed={contractSigned}
        />
      )}

      {(kitchen.status === "approved" || newOrders !== 0) && (
        <section
          aria-labelledby="orders-heading"
          className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="orders-heading" className="text-xl font-bold">
            Orders
          </h2>
          <LinkList
            items={[
              {
                href: "/kitchen/orders",
                label: "Orders",
                detail: newOrders ? `${newOrders} new to accept` : "No new orders",
              },
              { href: "/kitchen/prep", label: "Prep sheet", detail: "Meals to cook" },
              { href: "/kitchen/deliveries", label: "Deliveries", detail: "Drop-offs by area" },
              { href: "/kitchen/earnings", label: "Earnings and payouts", detail: "What you've earned" },
              {
                href: "/kitchen/problems",
                label: "Problems",
                detail: openProblems ? `${openProblems} to answer` : "Nothing to answer",
              },
              {
                href: "/kitchen/catering",
                label: "Catering",
                detail: kitchen.offers_catering ? "Requests and quotes" : "Off",
              },
              { href: "/kitchen/invite", label: "Invite customers", detail: "Your link and QR code" },
              { href: "/kitchen/reviews", label: "Reviews", detail: "What customers say" },
              { href: "/kitchen/gst", label: "GST", detail: kitchen.charges_gst ? "Charging GST" : "Off" },
            ]}
          />
        </section>
      )}

      {listing}

      {!done.payouts && (
        <Panel id="payouts-heading" title="Get paid">
          <GetPaid kitchen={kitchen} code={typeof payouts === "string" ? payouts : undefined} />
        </Panel>
      )}

      <Panel id="details-heading" title="Your kitchen">
        {detailsForm}
      </Panel>

      {!kitchen.is_test && (
        <Panel id="documents-heading" title="Permit and FOODSAFE">
          <p className="text-muted">
            Upload your renewed health operating permit before the current one expires.
          </p>
          {documentsPanel}
        </Panel>
      )}

      {["approved", "suspended"].includes(kitchen.status) && !kitchen.leaving_on && (
        <p className="text-sm text-muted">
          Stopping for good?{" "}
          <Link href="/kitchen/leave" className="font-semibold text-brand underline">
            Leave Tiffin Picks
          </Link>
        </p>
      )}
    </div>
  );
}

function wizardSteps(current: StepId, done: Partial<Record<StepId, boolean>>, sent = false): StepItem[] {
  const ids: StepId[] = ["details", "documents", "terms", "review", "payouts"];
  return ids.map((id) => ({
    label: STEP_LABELS[id],
    state: id === current ? "current" : done[id] ? "done" : "upcoming",
    href: id === "payouts" && !sent ? undefined : `/kitchen?step=${id}`,
  }));
}

function Wizard({
  steps,
  title,
  intro,
  children,
}: {
  steps: StepItem[];
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="wizard-heading"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <Stepper steps={steps} label="Kitchen sign-up" />
      <h2 id="wizard-heading" className="mt-8 text-2xl font-bold">
        {title}
      </h2>
      {intro && <p className="mt-1 mb-5 text-muted">{intro}</p>}
      <div className={intro ? "space-y-6" : "mt-5 space-y-6"}>{children}</div>
    </section>
  );
}

function StepNav({
  back,
  next,
  nextReady,
}: {
  back: StepId | null;
  next: StepId | null;
  nextReady: boolean;
}) {
  if (!back && !next) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
      {back && (
        <Link
          href={`/kitchen?step=${back}`}
          className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 font-semibold hover:border-muted"
        >
          <span aria-hidden="true">←&nbsp;</span>
          {STEP_LABELS[back]}
        </Link>
      )}
      {next && (
        <Link
          href={`/kitchen?step=${next}`}
          className={
            nextReady
              ? "inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark"
              : "inline-flex min-h-11 items-center px-1 font-semibold text-brand underline"
          }
        >
          {nextReady ? `Next: ${STEP_LABELS[next]}` : `Skip for now: ${STEP_LABELS[next]}`}
        </Link>
      )}
    </div>
  );
}

function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id={id} className="mb-4 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function LinkList({ items }: { items: { href: string; label: string; detail: string }[] }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className="flex min-h-12 items-center justify-between gap-3 py-3 font-semibold hover:text-brand"
          >
            <span>{item.label}</span>
            <span className="text-sm font-normal text-muted">
              {item.detail} <span aria-hidden="true">→</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type Doc = {
  id: string;
  kind: string;
  file_name: string;
  expires_on: string | null;
  status: string;
  review_note: string | null;
};

function Documents({
  documents,
  links,
  authorityName,
  isTest,
}: {
  documents: Doc[];
  links: Map<string, string>;
  authorityName?: string;
  isTest: boolean;
}) {
  return (
    <div>
      <p className="text-sm text-muted">
        {authorityName && <>Permits in your city come from {authorityName}. </>}
        <Link href="/vendors#permits" className="font-semibold text-brand underline">
          What you need
        </Link>
      </p>
      {isTest && <p className="mt-2 text-sm">Test kitchen: documents are optional.</p>}
      {documents.length > 0 && (
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line bg-surface">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{documentKindLabel(d.kind)}</p>
                <p className="truncate text-sm text-muted">
                  {d.file_name}
                  {d.expires_on && <> · expires {dateLabel(d.expires_on)}</>}
                </p>
                {d.status === "rejected" && d.review_note && (
                  <p className="mt-1 text-sm text-danger">To fix: {d.review_note}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <DocStatus status={d.status} />
                {links.get(d.id) && (
                  <a
                    href={links.get(d.id)}
                    target="_blank"
                    rel="noopener"
                    className="text-sm font-semibold underline"
                  >
                    View<span className="sr-only"> {d.file_name}</span>
                  </a>
                )}
                {d.status !== "accepted" && (
                  <form action={removeKitchenDocument}>
                    <input type="hidden" name="documentId" value={d.id} />
                    <button type="submit" className="min-h-11 text-sm font-semibold text-danger underline">
                      Remove<span className="sr-only"> {d.file_name}</span>
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 border-t border-line pt-6">
        <h3 className="mb-4 font-semibold">Upload a document</h3>
        <DocumentUploadForm />
      </div>
    </div>
  );
}

function GetPaid({ kitchen, code }: { kitchen: Kitchen; code?: string }) {
  return (
    <div id="payouts" className="scroll-mt-24 space-y-4">
      <PayoutsMessage code={code} />
      {!stripeReady() ? (
        <p className="text-muted">Adding bank details opens soon. We&apos;ll email you when it does.</p>
      ) : kitchen.payouts_enabled && !kitchen.stripe_details_due ? (
        <>
          <p className="text-muted">
            Your bank account is set up. We pay what you earn into it on your payout day.
          </p>
          <form action="/kitchen/payouts/dashboard" method="post">
            <Button type="submit" variant="secondary">
              See your payouts
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="text-muted">
            {kitchen.stripe_details_due && kitchen.stripe_account_id
              ? "Almost done: some boxes are still empty. Open anything marked Incomplete below, fill it in and press Submit."
              : "Add the bank account we should pay you into. It takes about five minutes. Our payments partner, Stripe, asks a few questions to confirm it's you and keeps your bank details safe; we never see them."}
          </p>
          <StripeOnboarding
            publishableKey={serverEnv.stripePublishableKey()!}
            started={!!kitchen.stripe_account_id}
          />
        </>
      )}
    </div>
  );
}

/** "a", "a and b", "a, b and c". */
const andList = (items: readonly string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const count = (n: number, one: string, many: string) =>
  n === 0 ? `No ${many} yet` : `${n} ${n === 1 ? one : many}`;

type Terms = {
  commission_bps: number;
  payout_frequency: "weekly" | "biweekly" | "monthly";
  payout_weekday: number;
  reserve_bps: number;
  new_kitchen_days: number;
  first_payout_delay_days: number;
  new_kitchen_daily_order_limit: number | null;
  new_kitchen_until: string | null;
};

/** The kitchen's own commission, payout schedule and new-kitchen protections, from vendor_terms(). */
function YourTerms({
  terms,
  acceptedOn,
  signed,
}: {
  terms: Terms;
  acceptedOn: string | null;
  signed: boolean;
}) {
  const today = todayInVancouver();
  const stillNew = terms.new_kitchen_until !== null && terms.new_kitchen_until > today;
  return (
    <section aria-labelledby="terms-heading" className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id="terms-heading" className="text-xl font-bold">
        Your terms
      </h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
        <li>
          {formatBps(terms.commission_bps)} commission on each order, paid out{" "}
          {describePayouts(terms.payout_frequency, terms.payout_weekday).toLowerCase()}.
        </li>
        {describeProtections({
          reserveBps: terms.reserve_bps,
          newKitchenDays: terms.new_kitchen_days,
          firstPayoutDelayDays: terms.first_payout_delay_days,
          dailyOrderLimit: terms.new_kitchen_daily_order_limit,
        }).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {stillNew && <p className="mt-3 text-sm">Your new-kitchen period ends on {terms.new_kitchen_until}.</p>}
      <p className="mt-3 text-sm">
        {acceptedOn && <>You agreed to these on {dateLabel(acceptedOn)}. </>}
        <Link href="/kitchen?step=terms" className="font-semibold text-brand underline">
          Read your terms
        </Link>
        {" · "}
        <Link href="/kitchen/rule-book" className="font-semibold text-brand underline">
          Rule book
        </Link>
        {signed && (
          <>
            {" · "}
            <Link href="/kitchen/contract" className="font-semibold text-brand underline">
              Your signed agreement
            </Link>
          </>
        )}
      </p>
    </section>
  );
}

function PayoutsMessage({ code }: { code?: string }) {
  if (code !== "error") return null;
  return (
    <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
      The payouts page didn&apos;t open. Please try again in a few minutes.
    </p>
  );
}

type Kitchen = NonNullable<Awaited<ReturnType<typeof myKitchen>>>;

function StatusBanner({ kitchen }: { kitchen: Kitchen }) {
  const box = "rounded-2xl p-5";
  switch (kitchen.status) {
    case "submitted":
      return (
        <div role="status" className={`${box} bg-brand-soft`}>
          <p className="font-semibold">We&apos;re checking your documents.</p>
          <p className="mt-1 text-sm">We&apos;ll email you when we&apos;re done.</p>
        </div>
      );
    case "approved":
      return (
        <div role="status" className={`${box} bg-brand-soft`}>
          <p className="font-semibold">
            Approved. Permit checked on {dateLabel(kitchen.permit_checked_at!)}.
          </p>
          <p className="mt-1 text-sm">
            Your permit expires on {dateLabel(kitchen.permit_expires_on!)}. Upload the renewed one before
            then.
          </p>
        </div>
      );
    case "rejected":
      return (
        <div role="alert" className={`${box} border border-danger bg-surface`}>
          <p className="font-semibold text-danger">Please fix a few things and send it again.</p>
          {kitchen.review_note && <p className="mt-1">{kitchen.review_note}</p>}
        </div>
      );
    case "suspended":
      return (
        <div role="alert" className={`${box} border border-danger bg-surface`}>
          <p className="font-semibold text-danger">Your kitchen is suspended.</p>
          {kitchen.review_note && <p className="mt-1">{kitchen.review_note}</p>}
          <p className="mt-1 text-sm">Questions? Email hello@tiffinpicks.ca.</p>
        </div>
      );
    default:
      return (
        <div className={`${box} bg-surface`}>
          <p className="font-semibold">Finish these steps, then send your kitchen for review.</p>
        </div>
      );
  }
}

function DocStatus({ status }: { status: string }) {
  const styles: Record<string, [string, string]> = {
    pending: ["Waiting for review", "bg-cream text-ink"],
    accepted: ["Accepted", "bg-brand-soft text-brand"],
    rejected: ["Needs replacing", "bg-danger/10 text-danger"],
  };
  const [label, cls] = styles[status] ?? [status, ""];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>;
}

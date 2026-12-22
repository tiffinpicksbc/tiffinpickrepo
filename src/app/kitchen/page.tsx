import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  AgreementForm,
  DocumentUploadForm,
  KitchenDetailsForm,
  SubmitForReviewForm,
} from "@/components/kitchen/forms";
import { StripeOnboarding } from "@/components/kitchen/stripe-onboarding";
import { Button } from "@/components/ui/button";
import { cityOptions, healthAuthorityOf } from "@/server/cities";
import { VENDOR_AGREEMENT_SECTIONS, VENDOR_AGREEMENT_VERSION } from "@/lib/legal/vendor-agreement";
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

async function Portal({ searchParams }: { searchParams: SearchParams }) {
  const { payouts } = await searchParams;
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
        <Step n={1} title="Your kitchen" done={false}>
          <p className="mb-5 text-muted">Start with the basics. You can change these later.</p>
          <KitchenDetailsForm isNew cities={cities} />
        </Step>
      </div>
    );
  }

  const { data: docs } = await supabase
    .from("vendor_documents")
    .select("id, kind, file_name, expires_on, status, review_note, storage_path, created_at")
    .eq("vendor_id", kitchen.id)
    .order("created_at", { ascending: false });
  const documents = docs ?? [];
  const { data: termsRows } = await supabase.rpc("vendor_terms", { p_vendor: kitchen.id });
  const terms = termsRows?.[0];
  const links = new Map<string, string>();
  for (const d of documents) {
    const { data } = await supabase.storage.from("vendor-documents").createSignedUrl(d.storage_path, 300);
    if (data) links.set(d.id, data.signedUrl);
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
    dishes === 0 && "a dish",
    plans === 0 && "an active plan",
    zones === 0 && "a delivery city",
    deliveryDays === 0 && "a delivery day",
  ].filter((x): x is string => !!x);

  const has = (kind: string) => documents.some((d) => d.kind === kind && d.status !== "rejected");
  const docsDone = has("health_permit") && has("foodsafe");
  const agreed = kitchen.agreement_version === VENDOR_AGREEMENT_VERSION;
  const canSubmit = kitchen.status === "draft" || kitchen.status === "rejected";
  const authority = await healthAuthorityOf(kitchen.base_city);

  return (
    <div className="space-y-8">
      {header}
      <StatusBanner kitchen={kitchen} />
      {kitchen.leaving_on && (
        <p role="status" className="rounded-xl border border-line bg-surface p-4">
          You&apos;re leaving Tiffin Picks. Your last delivery day is {eventDateLabel(kitchen.leaving_on)}.{" "}
          <Link href="/kitchen/leave" className="font-semibold text-brand underline">
            What happens now
          </Link>
        </p>
      )}

      {terms && <YourTerms terms={terms} />}

      {(kitchen.status === "approved" || newOrders !== 0) && (
        <section
          aria-labelledby="orders-heading"
          className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="orders-heading" className="text-xl font-bold">
            Orders
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {[
              {
                href: "/kitchen/orders",
                label: "Orders",
                detail: newOrders ? `${newOrders} new to accept` : "No new orders",
              },
              { href: "/kitchen/prep", label: "Prep sheet", detail: "Meals to cook" },
              { href: "/kitchen/deliveries", label: "Deliveries", detail: "Drop-offs by area" },
              {
                href: "/kitchen/earnings",
                label: "Earnings and payouts",
                detail: "What you've earned",
              },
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
              { href: "/kitchen/reviews", label: "Reviews", detail: "What customers say" },
            ].map((item) => (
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
        </section>
      )}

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
        <ul className="mt-4 divide-y divide-line">
          {[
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
          ].map((item) => (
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
      </section>

      <Step n={1} title="Your kitchen" done>
        <KitchenDetailsForm
          cities={cities}
          isNew={false}
          current={{
            businessName: kitchen.business_name,
            city: kitchen.base_city,
            phone: kitchen.phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3"),
            about: kitchen.about ?? "",
          }}
        />
      </Step>

      <Step n={2} title="Permit and FOODSAFE" done={docsDone}>
        <p className="text-muted">
          Upload your health operating permit (with its expiry date) and the FOODSAFE Level 1 certificate of
          the owner or cook.
          {authority && <> Permits in your city come from {authority.name}.</>}{" "}
          <Link href="/vendors#permits" className="font-semibold text-brand underline">
            What you need
          </Link>
        </p>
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
      </Step>

      <Step n={3} title="Kitchen agreement" done={agreed}>
        <p className="rounded-xl bg-turmeric-soft p-3 text-sm">
          <span className="font-semibold">DRAFT.</span> A lawyer is writing the full agreement. These are the
          main points; we will ask you to accept the final version before you take orders.
        </p>
        <div className="mt-4 space-y-4">
          {VENDOR_AGREEMENT_SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="font-semibold">{section.title}</h3>
              <ul className="mt-1 list-disc space-y-1.5 pl-5 text-muted">
                {section.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-5">
          {agreed && kitchen.agreement_accepted_at ? (
            <p className="font-semibold text-brand">
              Accepted on {dateLabel(kitchen.agreement_accepted_at)}.
            </p>
          ) : (
            <AgreementForm />
          )}
        </div>
      </Step>

      {(kitchen.status === "submitted" || kitchen.status === "approved") && (
        <Step n={5} title="Get paid" done={kitchen.payouts_enabled}>
          <div id="payouts" className="scroll-mt-24 space-y-4">
            <PayoutsMessage code={typeof payouts === "string" ? payouts : undefined} />
            {!stripeReady() ? (
              <p className="text-muted">Payout setup opens soon. We&apos;ll email you when it does.</p>
            ) : kitchen.payouts_enabled && !kitchen.stripe_details_due ? (
              <>
                <p className="text-muted">
                  Payouts are on. We pay your earnings into your bank through Stripe on your payout schedule.
                </p>
                <form action="/kitchen/payouts/dashboard" method="post">
                  <Button type="submit" variant="secondary">
                    Open your Stripe payouts dashboard
                  </Button>
                </form>
              </>
            ) : (
              <>
                <p className="text-muted">
                  {kitchen.stripe_details_due && kitchen.stripe_account_id
                    ? "Stripe needs a few more details before we can pay you. Continue below."
                    : "We pay you through Stripe, which checks your identity and holds your bank details; we never see them. It takes about five minutes, right here. Your kitchen goes live once your permit is checked and payouts are on."}
                </p>
                <StripeOnboarding
                  publishableKey={serverEnv.stripePublishableKey()!}
                  started={!!kitchen.stripe_account_id}
                />
              </>
            )}
          </div>
        </Step>
      )}

      {canSubmit && (
        <Step n={4} title="Send for review" done={false}>
          <p className="mb-4 text-muted">
            We check your documents, usually within two working days, and email you either way.
          </p>
          <SubmitForReviewForm ready={docsDone && agreed} />
        </Step>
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
function YourTerms({ terms }: { terms: Terms }) {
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
    </section>
  );
}

function PayoutsMessage({ code }: { code?: string }) {
  if (code !== "error") return null;
  return (
    <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
      We couldn&apos;t reach Stripe. Please try again in a few minutes.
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

function Step({
  n,
  title,
  done,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`step-${n}`} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={`step-${n}`} className="text-xl font-bold">
          <span className="text-muted">Step {n}.</span> {title}
        </h2>
        {done && <span className="text-sm font-semibold text-brand">Done</span>}
      </div>
      {children}
    </section>
  );
}

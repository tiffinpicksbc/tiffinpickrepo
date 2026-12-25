import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  CommissionModelForm,
  CreditRulesForm,
  OrderRulesForm,
  PlatformTermsForm,
} from "@/components/admin/terms-forms";
import { shortCityLabel } from "@/lib/constants/cities";
import {
  describePayouts,
  describeProtections,
  formatBps,
  type PayoutFrequency,
} from "@/lib/marketplace/terms";
import { vendorStatusLabel } from "@/lib/marketplace/vendor-status";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Terms and rules" };

export default function TermsPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Terms />
    </Suspense>
  );
}

async function Terms() {
  const { supabase } = await requireAdmin();
  const [{ data: settings }, { data: kitchens }] = await Promise.all([
    supabase.from("platform_settings").select("*").single(),
    supabase
      .from("vendors")
      .select(
        "id, business_name, base_city, status, commission_bps, payout_frequency, payout_weekday, terms_note, reserve_bps, new_kitchen_days, first_payout_delay_days, new_kitchen_daily_order_limit",
      )
      .is("deleted_at", null)
      .order("business_name"),
  ]);
  if (!settings) throw new Error("platform_settings row is missing");

  const defaultBps = settings.default_commission_bps;
  const custom = (kitchens ?? []).filter(
    (k) =>
      k.commission_bps !== null ||
      k.payout_frequency !== null ||
      k.payout_weekday !== null ||
      hasCustomProtections(k),
  ).length;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Terms and rules</h1>
        <p className="mt-1 text-muted">
          Defaults apply to every kitchen unless you set its own terms. Each order keeps the rate it was
          placed at, so changes apply to new orders only. Every change is logged.
        </p>
      </div>

      <section
        aria-labelledby="defaults-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="defaults-heading" className="text-xl font-bold">
          Defaults
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          Now: {formatBps(defaultBps)} commission, paid out{" "}
          {describePayouts(settings.default_payout_frequency, settings.default_payout_weekday).toLowerCase()}.
        </p>
        <ul className="-mt-3 mb-5 list-disc space-y-1 pl-5 text-sm text-muted">
          {describeProtections({
            reserveBps: settings.default_reserve_bps,
            newKitchenDays: settings.default_new_kitchen_days,
            firstPayoutDelayDays: settings.default_first_payout_delay_days,
            dailyOrderLimit: settings.default_new_kitchen_daily_order_limit,
          }).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <PlatformTermsForm
          current={{
            commissionPercent: formatBps(defaultBps).replace("%", ""),
            payoutFrequency: settings.default_payout_frequency,
            payoutWeekday: settings.default_payout_weekday,
            protections: {
              reservePercent: formatBps(settings.default_reserve_bps).replace("%", ""),
              newKitchenDays: String(settings.default_new_kitchen_days),
              firstPayoutDelayDays: String(settings.default_first_payout_delay_days),
              orderLimit: settings.default_new_kitchen_daily_order_limit?.toString() ?? "",
            },
          }}
        />
      </section>

      <section
        aria-labelledby="model-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="model-heading" className="text-xl font-bold">
          Commission by who found the customer
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          Now: {formatBps(defaultBps)} on a customer we found for their first {settings.found_intro_months}{" "}
          months with a kitchen, then {formatBps(settings.found_later_commission_bps)};{" "}
          {formatBps(settings.own_customer_commission_bps)} on a kitchen&apos;s own customers. A kitchen with
          its own commission below pays that in the first months instead, and the other two rates never go
          above it. The{" "}
          <a href="/admin/rule-book" className="font-semibold text-brand underline">
            kitchen rule book
          </a>{" "}
          explains these to kitchens.
        </p>
        <CommissionModelForm
          current={{
            foundIntroMonths: String(settings.found_intro_months),
            foundLater: formatBps(settings.found_later_commission_bps).replace("%", ""),
            own: formatBps(settings.own_customer_commission_bps).replace("%", ""),
            linkDays: String(settings.kitchen_link_days),
            claimDays: String(settings.own_claim_days),
            ownWelcomeCredit: String(settings.own_welcome_credit_cents / 100),
          }}
        />
      </section>

      <section
        aria-labelledby="rules-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="rules-heading" className="text-xl font-bold">
          Order rules
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          Customer and kitchen pages show these numbers, so a change shows up everywhere at once. Orders
          already placed keep the catering cancellation window they were booked with.
        </p>
        <OrderRulesForm
          current={{
            changeCutoffHours: String(settings.change_cutoff_hours),
            cateringMinDaysAhead: String(settings.catering_min_days_ahead),
            cateringCancelHours: String(settings.default_catering_cancel_hours),
            leavingNoticeDays: String(settings.leaving_notice_days),
          }}
        />
      </section>

      <section
        aria-labelledby="credits-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="credits-heading" className="text-xl font-bold">
          Tiffin Picks credit
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          Credits come off the food price and out of our commission, so kitchens always earn the same. A
          credit is only used on an order whose commission covers it, so we never lose money on an order. To
          end an offer, set its amount to $0: no new credits are given, and credits already given still work
          until they expire. Customers are told we can end the offers at any time.
        </p>
        <CreditRulesForm
          current={{
            launchCredit: String(settings.launch_credit_cents / 100),
            creditAmount: String(settings.credit_amount_cents / 100),
            creditEvery: String(settings.credit_every_cents / 100),
            creditMinOrder: String(settings.credit_min_order_cents / 100),
            creditDays: String(settings.credit_days),
            referralCredit: String(settings.referral_credit_cents / 100),
            referralLimit: String(settings.referral_monthly_limit),
          }}
        />
      </section>

      <section aria-labelledby="kitchens-heading" className="space-y-3">
        <h2 id="kitchens-heading" className="text-xl font-bold">
          Kitchens
        </h2>
        <p className="text-sm text-muted">
          {kitchens?.length ?? 0} {kitchens?.length === 1 ? "kitchen" : "kitchens"}, {custom} with their own
          terms.
        </p>
        <div
          role="region"
          aria-labelledby="kitchens-heading"
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-line bg-surface"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-cream">
              <tr>
                <th scope="col" className="p-3">
                  Kitchen
                </th>
                <th scope="col" className="p-3">
                  Status
                </th>
                <th scope="col" className="p-3">
                  Commission
                </th>
                <th scope="col" className="p-3">
                  Payouts
                </th>
                <th scope="col" className="p-3">
                  Protections
                </th>
              </tr>
            </thead>
            <tbody>
              {(kitchens ?? []).map((k) => {
                const frequency = (k.payout_frequency ??
                  settings.default_payout_frequency) as PayoutFrequency;
                const weekday = k.payout_weekday ?? settings.default_payout_weekday;
                const customPayouts = k.payout_frequency !== null || k.payout_weekday !== null;
                return (
                  <tr key={k.id} className="border-t border-line align-top">
                    <td className="p-3">
                      <Link
                        href={`/admin/terms/${k.id}`}
                        className="font-semibold text-brand underline"
                        aria-label={`Edit terms for ${k.business_name}`}
                      >
                        {k.business_name}
                      </Link>
                      <span className="block text-muted">{shortCityLabel(k.base_city)}</span>
                      {k.terms_note && <span className="mt-1 block text-xs text-muted">{k.terms_note}</span>}
                    </td>
                    <td className="p-3">{vendorStatusLabel(k.status)}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="font-semibold tabular-nums">
                        {formatBps(k.commission_bps ?? defaultBps)}
                      </span>{" "}
                      <Tag custom={k.commission_bps !== null} />
                    </td>
                    <td className="p-3">
                      {describePayouts(frequency, weekday)} <Tag custom={customPayouts} />
                    </td>
                    <td className="p-3">
                      <Tag custom={hasCustomProtections(k)} />
                    </td>
                  </tr>
                );
              })}
              {!kitchens?.length && (
                <tr>
                  <td colSpan={5} className="p-3 text-muted">
                    No kitchens yet. They appear here once kitchen sign-up opens.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function hasCustomProtections(k: {
  reserve_bps: number | null;
  new_kitchen_days: number | null;
  first_payout_delay_days: number | null;
  new_kitchen_daily_order_limit: number | null;
}) {
  return (
    k.reserve_bps !== null ||
    k.new_kitchen_days !== null ||
    k.first_payout_delay_days !== null ||
    k.new_kitchen_daily_order_limit !== null
  );
}

function Tag({ custom }: { custom: boolean }) {
  return custom ? (
    <span className="rounded-full bg-turmeric-soft px-2 py-0.5 text-xs font-semibold">Custom</span>
  ) : (
    <span className="text-xs text-muted">Default</span>
  );
}

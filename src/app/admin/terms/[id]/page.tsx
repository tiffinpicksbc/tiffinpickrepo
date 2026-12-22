import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KitchenTermsForm } from "@/components/admin/terms-forms";
import { shortCityLabel } from "@/lib/constants/cities";
import { formatBps, PAYOUT_FREQUENCIES, WEEKDAYS } from "@/lib/marketplace/terms";
import { vendorStatusLabel } from "@/lib/marketplace/vendor-status";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Kitchen terms" };

type Params = Promise<{ id: string }>;

export default function KitchenTermsPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <KitchenTerms params={params} />
    </Suspense>
  );
}

async function KitchenTerms({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: kitchen }, { data: settings }] = await Promise.all([
    supabase
      .from("vendors")
      .select(
        "id, business_name, base_city, status, commission_bps, payout_frequency, payout_weekday, terms_note, reserve_bps, new_kitchen_days, first_payout_delay_days, new_kitchen_daily_order_limit, first_approved_at",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("platform_settings").select("*").single(),
  ]);
  if (!kitchen || !settings) notFound();

  const frequencyLabel = PAYOUT_FREQUENCIES.find((f) => f.value === settings.default_payout_frequency)?.label;

  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/admin/terms" className="text-sm font-semibold text-brand underline">
        ← Commission and payouts
      </Link>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{kitchen.business_name}</h1>
        <p className="mt-1 text-muted">
          {shortCityLabel(kitchen.base_city)} · {vendorStatusLabel(kitchen.status)}
          {kitchen.first_approved_at && <> · first approved {kitchen.first_approved_at.slice(0, 10)}</>}
        </p>
      </div>
      <section aria-label="Terms" className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <KitchenTermsForm
          current={{
            vendorId: kitchen.id,
            commissionPercent:
              kitchen.commission_bps === null ? "" : formatBps(kitchen.commission_bps).replace("%", ""),
            payoutFrequency: kitchen.payout_frequency ?? "default",
            payoutWeekday: kitchen.payout_weekday === null ? "default" : String(kitchen.payout_weekday),
            protections: {
              reservePercent:
                kitchen.reserve_bps === null ? "" : formatBps(kitchen.reserve_bps).replace("%", ""),
              newKitchenDays: kitchen.new_kitchen_days?.toString() ?? "",
              firstPayoutDelayDays: kitchen.first_payout_delay_days?.toString() ?? "",
              orderLimit: kitchen.new_kitchen_daily_order_limit?.toString() ?? "",
            },
            note: kitchen.terms_note ?? "",
          }}
          defaults={[
            formatBps(settings.default_commission_bps),
            frequencyLabel ?? "Weekly",
            WEEKDAYS[settings.default_payout_weekday - 1],
          ]}
          defaultProtections={{
            reservePercent: formatBps(settings.default_reserve_bps).replace("%", ""),
            newKitchenDays: String(settings.default_new_kitchen_days),
            firstPayoutDelayDays: String(settings.default_first_payout_delay_days),
            orderLimit: settings.default_new_kitchen_daily_order_limit?.toString() ?? "",
          }}
        />
      </section>
      <p className="text-sm text-muted">
        New terms apply to orders placed from now on, and protections to payouts not yet made. Orders already
        placed keep the rate they were placed at.
      </p>
    </div>
  );
}

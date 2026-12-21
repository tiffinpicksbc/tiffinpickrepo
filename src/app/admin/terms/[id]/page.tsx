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
        "id, business_name, base_city, status, commission_bps, payout_frequency, payout_weekday, terms_note",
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
            note: kitchen.terms_note ?? "",
          }}
          defaults={[
            formatBps(settings.default_commission_bps),
            frequencyLabel ?? "Weekly",
            WEEKDAYS[settings.default_payout_weekday - 1],
          ]}
        />
      </section>
      <p className="text-sm text-muted">
        New terms apply to orders placed from now on. Orders already placed keep the rate they were placed at.
      </p>
    </div>
  );
}

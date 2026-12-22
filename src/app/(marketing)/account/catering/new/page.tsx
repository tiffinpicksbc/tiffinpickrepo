import type { Metadata } from "next";
import Link from "next/link";
import { CateringRequestForm } from "@/components/catering/request-form";
import { requireCustomer } from "@/server/account/auth";
import { openCities } from "@/server/kitchens";
import { createServiceClient } from "@/server/supabase/service";

export const metadata: Metadata = { title: "Ask for catering", robots: { index: false, follow: false } };

/** Today's date in Vancouver plus `days`, as YYYY-MM-DD. */
const vancouverDate = (days = 0) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

export default async function NewCateringRequestPage() {
  await requireCustomer("/account/catering/new");
  const cities = await openCities();
  const { data: settings } = await createServiceClient()
    .from("platform_settings")
    .select("catering_min_days_ahead")
    .single();
  const minDays = settings?.catering_min_days_ahead ?? 3;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 pb-16">
      <Link href="/account" className="text-sm font-semibold text-brand hover:underline">
        ← My orders
      </Link>
      <h1 className="mt-4 font-display text-4xl leading-tight">Catering for your event</h1>
      <p className="mt-3 text-lg text-muted">
        Tell local kitchens about your party, puja or office lunch. Those that cater and deliver to your city
        send you a quote with a menu and a price, and you pick one.
      </p>
      <div className="mt-8">
        {cities.length === 0 ? (
          <p className="rounded-2xl border border-line p-5">
            Ordering isn&apos;t open in any city yet, so kitchens can&apos;t take catering requests.
            We&apos;ll email you when it opens if you&apos;re on the waitlist.
          </p>
        ) : (
          <CateringRequestForm
            cities={cities}
            minDate={vancouverDate(minDays)}
            maxDate={vancouverDate(180)}
            minDays={minDays}
          />
        )}
      </div>
    </div>
  );
}

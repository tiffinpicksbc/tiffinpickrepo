import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site";
import { stopPriceAlerts } from "@/server/actions/outside-kitchens";

export const metadata: Metadata = { title: "Stop price alerts", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The stop link in price alert emails. Opening it changes nothing (mail scanners open links); the button does. */
export default async function StopPriceAlertsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t : "";
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Stop price alerts</h1>
      {params.done === "1" ? (
        <p role="status" className="mt-4 text-lg">
          Done. We won&apos;t email you about prices again. You can turn them back on under My orders.
        </p>
      ) : params.done === "0" ? (
        <p role="status" className="mt-4 text-lg">
          We couldn&apos;t find that link. Please email {site.contactEmail} and we&apos;ll stop them right
          away.
        </p>
      ) : (
        <form action={stopPriceAlerts} className="mt-4 space-y-4">
          <p className="text-lg text-muted">
            Press the button and we&apos;ll stop emailing you when kitchens you saved change their prices.
          </p>
          <input type="hidden" name="t" value={token} />
          <Button type="submit">Stop price alerts</Button>
        </form>
      )}
    </div>
  );
}

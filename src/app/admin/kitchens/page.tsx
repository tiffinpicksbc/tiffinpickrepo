import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { shortCityLabel } from "@/lib/constants/cities";
import { vendorStatusLabel } from "@/lib/marketplace/vendor-status";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Kitchens" };

// Waiting for review first, then the rest.
const ORDER = ["submitted", "rejected", "draft", "approved", "suspended", "removed"];

export default function KitchensPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Kitchens />
    </Suspense>
  );
}

async function Kitchens() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("vendors")
    .select("id, business_name, base_city, status, submitted_at, permit_expires_on, payouts_enabled")
    .order("submitted_at", { ascending: true, nullsFirst: false });
  const kitchens = (data ?? []).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const waiting = kitchens.filter((k) => k.status === "submitted").length;
  const soon = addDays(todayInVancouver(), 30);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Kitchens</h1>
        <p className="mt-1 text-muted">
          {waiting === 0 ? "Nothing waiting for review." : `${waiting} waiting for review.`}
        </p>
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {kitchens.map((k) => (
          <li key={k.id}>
            <Link
              href={`/admin/kitchens/${k.id}`}
              className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-cream"
            >
              <span>
                <span className="block font-semibold">{k.business_name}</span>
                <span className="block text-sm text-muted">
                  {shortCityLabel(k.base_city)}
                  {k.permit_expires_on && <> · permit expires {k.permit_expires_on}</>}
                  {k.status === "approved" && !k.payouts_enabled && <> · payouts not set up</>}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {k.permit_expires_on && k.permit_expires_on <= soon && k.status === "approved" && (
                  <span className="rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger">
                    Permit expiring
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${k.status === "submitted" ? "bg-turmeric-soft" : "bg-cream"}`}
                >
                  {vendorStatusLabel(k.status)}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {kitchens.length === 0 && <li className="p-4 text-muted">No kitchens have signed up yet.</li>}
      </ul>
    </div>
  );
}

/** "2027-01-30" plus n days, as a date string. */
function addDays(isoDate: string, n: number) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { shortCityLabel } from "@/lib/constants/cities";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Reviews" };

export default function KitchenReviewsPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Reviews />
    </Suspense>
  );
}

const avg = (values: number[]) => (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
const month = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "America/Vancouver",
  });

async function Reviews() {
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase
    .from("reviews")
    .select("id, taste, portion, on_time, comment, city, created_at, hidden_at, orders(code)")
    .eq("vendor_id", kitchen.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const reviews = data ?? [];
  const shown = reviews.filter((r) => !r.hidden_at);

  return (
    <KitchenSubpage
      title="Reviews"
      intro="Customers can rate an order once a meal is delivered. Reviews show on your page without their names."
    >
      {shown.length > 0 && (
        <Panel id="averages-heading" title="Your ratings">
          <dl className="grid grid-cols-3 gap-3 text-center">
            {(
              [
                ["Taste", shown.map((r) => r.taste)],
                ["Portion", shown.map((r) => r.portion)],
                ["On time", shown.map((r) => r.on_time)],
              ] as const
            ).map(([label, values]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold">{avg([...values])}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted">
            From {shown.length} review{shown.length === 1 ? "" : "s"}.
          </p>
        </Panel>
      )}
      <Panel id="list-heading" title="All reviews">
        {reviews.length === 0 ? (
          <p className="text-muted">No reviews yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {reviews.map((r) => (
              <li key={r.id} className="py-3">
                {r.comment && <p>{r.comment}</p>}
                <p className="mt-1 text-sm text-muted">
                  Taste {r.taste}, portion {r.portion}, on time {r.on_time} · {r.orders?.code} ·{" "}
                  {shortCityLabel(r.city)} · {month(r.created_at)}
                  {r.hidden_at && " · Hidden by Tiffin Picks"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}

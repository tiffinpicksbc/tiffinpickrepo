import { Button } from "@/components/ui/button";
import { setReviewHidden } from "@/server/actions/reviews";
import type { createSessionClient } from "@/server/supabase/session";

type Client = Awaited<ReturnType<typeof createSessionClient>>;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "America/Vancouver",
  });

/** A kitchen's reviews for admins, with Hide (needs a reason) and Show again. Hidden reviews leave the public page. */
export async function AdminKitchenReviews({ supabase, vendorId }: { supabase: Client; vendorId: string }) {
  const { data } = await supabase
    .from("reviews")
    .select("id, taste, portion, on_time, comment, created_at, hidden_at, hidden_reason, orders(code)")
    .eq("vendor_id", vendorId)
    .order("created_at", { ascending: false })
    .limit(100);
  const reviews = data ?? [];
  return (
    <section aria-labelledby="reviews-heading" className="space-y-3">
      <h2 id="reviews-heading" className="text-xl font-bold">
        Reviews
      </h2>
      {reviews.length === 0 ? (
        <p className="text-muted">No reviews yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {reviews.map((r) => (
            <li key={r.id} className="space-y-2 px-4 py-3">
              <p className="text-sm text-muted">
                {r.orders?.code} · {day(r.created_at)} · taste {r.taste}, portion {r.portion}, on time{" "}
                {r.on_time}
                {r.hidden_at && (
                  <span className="font-semibold text-danger"> · Hidden: {r.hidden_reason}</span>
                )}
              </p>
              {r.comment && <p>{r.comment}</p>}
              <form action={setReviewHidden} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="reviewId" value={r.id} />
                <input type="hidden" name="vendorId" value={vendorId} />
                <input type="hidden" name="hidden" value={r.hidden_at ? "false" : "true"} />
                {!r.hidden_at && (
                  <label className="text-sm">
                    <span className="block font-semibold">Reason to hide</span>
                    <input
                      name="reason"
                      required
                      minLength={3}
                      maxLength={300}
                      className="mt-1 rounded-xl border border-line px-3 py-2"
                    />
                  </label>
                )}
                <Button type="submit" variant="secondary">
                  {r.hidden_at ? "Show again" : "Hide"}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

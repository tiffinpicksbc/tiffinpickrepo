import { TIFFY } from "@/lib/tiffy/answer";
import { shortCityLabel } from "@/lib/constants/cities";
import { ratingLabel } from "@/lib/validation/reviews";
import type { KitchenReview } from "@/server/kitchens";

const avg = (reviews: KitchenReview[], key: "taste" | "portion" | "on_time") =>
  Math.round((reviews.reduce((sum, r) => sum + r[key], 0) / reviews.length) * 10) / 10;

const month = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

const SCORES = [
  ["Taste", "taste"],
  ["Portion", "portion"],
  ["On time", "on_time"],
] as const;

/** Ratings and reviews from customers who had a meal delivered. Shown without names. */
export function KitchenReviews({
  reviews,
  summary,
}: {
  reviews: KitchenReview[];
  /** Tiffy's one line from the written reviews (`review-summaries` job), if there is one. */
  summary?: { summary: string; review_count: number } | null;
}) {
  const withText = reviews.filter((r) => r.comment).slice(0, 10);
  return (
    <section aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="text-xl font-bold">
        Reviews
      </h2>
      {reviews.length === 0 ? (
        <p className="mt-2 text-muted">No reviews yet. Only customers who had a meal delivered can review.</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-3 rounded-2xl border border-line p-4 text-center">
            {SCORES.map(([label, key]) => (
              <div key={key}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold">
                  {ratingLabel(avg(reviews, key))}
                  <span className="text-sm font-normal text-muted"> / 5</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm text-muted">
            From {reviews.length} review{reviews.length === 1 ? "" : "s"} by customers who had a meal
            delivered.
          </p>
          {summary && (
            <div className="mt-4 rounded-2xl bg-brand-soft px-4 py-3">
              <p>{summary.summary}</p>
              <p className="mt-1 text-sm text-muted">
                Summary by {TIFFY}, our AI helper, from {summary.review_count} written reviews. It can make
                mistakes; read the reviews below.
              </p>
            </div>
          )}
          {withText.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
              {withText.map((r, i) => (
                <li key={i} className="px-4 py-3">
                  <p>{r.comment}</p>
                  <p className="mt-1 text-sm text-muted">
                    Taste {r.taste}, portion {r.portion}, on time {r.on_time} · A customer in{" "}
                    {shortCityLabel(r.city)} · {month(r.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

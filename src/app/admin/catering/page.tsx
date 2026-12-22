import type { Metadata } from "next";
import { Suspense } from "react";
import { shortCityLabel } from "@/lib/constants/cities";
import { CATERING_REQUEST_STATUS_LABELS, eventDateLabel } from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Catering" };

export default function AdminCateringPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Catering />
    </Suspense>
  );
}

/** Read-only: requests, how many kitchens quoted and the lowest quote. Bookings are ordinary orders. */
async function Catering() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("catering_requests")
    .select(
      "id, code, city, event_on, guests, status, catering_quotes(food_cents, delivery_fee_cents, status)",
    )
    .order("event_on", { ascending: false })
    .order("id")
    .limit(200);
  const requests = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Catering</h1>
        <p className="mt-1 text-muted">
          Requests from customers and the quotes kitchens sent. A booked request is an order like any other.
        </p>
      </div>
      {requests.length === 0 ? (
        <p className="text-muted">No requests yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line">
              <tr>
                <th className="px-4 py-2 font-semibold">Request</th>
                <th className="px-4 py-2 font-semibold">Event</th>
                <th className="px-4 py-2 font-semibold">Guests</th>
                <th className="px-4 py-2 font-semibold">Quotes</th>
                <th className="px-4 py-2 font-semibold">Lowest</th>
                <th className="px-4 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {requests.map((r) => {
                const quotes = (r.catering_quotes ?? []).filter((q) => q.status !== "withdrawn");
                const lowest = quotes.length
                  ? Math.min(...quotes.map((q) => q.food_cents + q.delivery_fee_cents))
                  : null;
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2">{r.code}</td>
                    <td className="px-4 py-2">
                      {eventDateLabel(r.event_on)}, {shortCityLabel(r.city)}
                    </td>
                    <td className="px-4 py-2">{r.guests}</td>
                    <td className="px-4 py-2">{quotes.length}</td>
                    <td className="px-4 py-2">{lowest === null ? "None" : formatCents(lowest)}</td>
                    <td className="px-4 py-2">{CATERING_REQUEST_STATUS_LABELS[r.status]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

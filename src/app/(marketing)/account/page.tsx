import type { Metadata } from "next";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { orderStatusLabel } from "@/lib/marketplace/orders";
import { formatCents } from "@/lib/validation/menu";
import { requireCustomer } from "@/server/account/auth";
import { signOutCustomer } from "@/server/actions/account-auth";

export const metadata: Metadata = { title: "My orders", robots: { index: false, follow: false } };

const dateLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export default async function AccountPage() {
  const { supabase, user } = await requireCustomer();
  const { data } = await supabase.rpc("my_orders");
  const orders = data ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My orders</h1>
          <p className="mt-1 text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <form action={signOutCustomer}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
      </div>

      {orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line p-6 text-center">
          <p className="font-semibold">No orders yet</p>
          <p className="mt-1 text-muted">Find a kitchen that delivers to you and pick a plan.</p>
          <ButtonLink href="/kitchens" className="mt-4">
            Browse kitchens
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/account/orders/${o.id}`}
                className="block rounded-2xl border border-line p-4 hover:border-ink sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">{o.kitchen_name}</span>
                  <span className="text-sm text-muted">{o.code}</span>
                </div>
                <p className="mt-1 text-sm">
                  {o.plan_name} · {o.meals} {o.meals === 1 ? "meal" : "meals"} · {formatCents(o.total_cents)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {orderStatusLabel(o.status)}
                  {o.next_delivery && ` · Next meal ${dateLabel(o.next_delivery)}`}
                  {Number(o.meals_left) > 0 && ` · ${o.meals_left} left`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

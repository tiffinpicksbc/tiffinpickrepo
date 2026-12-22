import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportIssueForm } from "@/components/account/report-issue-form";
import { requireCustomer } from "@/server/account/auth";

export const metadata: Metadata = { title: "Report a problem", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { meal } = await searchParams;
  if (!UUID.test(id) || typeof meal !== "string" || !UUID.test(meal)) notFound();
  const { supabase } = await requireCustomer(`/account/orders/${id}/report?meal=${meal}`);
  // RLS: customers read only their own meals.
  const { data: delivery } = await supabase
    .from("deliveries")
    .select("id, deliver_on, order_id, orders(code)")
    .eq("id", meal)
    .eq("order_id", id)
    .maybeSingle();
  if (!delivery) notFound();
  const day = new Date(`${delivery.deliver_on}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto max-w-xl px-4 pt-8 pb-16">
      <Link href={`/account/orders/${id}`} className="text-sm font-semibold text-brand hover:underline">
        ← Order {delivery.orders?.code}
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Report a problem</h1>
      <p className="mt-1 text-muted">Your meal on {day}.</p>
      <div className="mt-6">
        <ReportIssueForm orderId={id} deliveryId={meal} />
      </div>
    </div>
  );
}

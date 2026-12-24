import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { requireCustomer } from "@/server/account/auth";

export const metadata: Metadata = { title: "Delete my account", robots: { index: false, follow: false } };

/** Founder, 2026-12-24: customers can delete their account themselves. */
export default async function DeleteAccountPage() {
  const { supabase, user } = await requireCustomer("/account/delete");
  const { count } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", user.id)
    .in("status", ["awaiting_kitchen", "active", "paused"]);
  const running = (count ?? 0) > 0;
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-16">
      <h1 className="text-3xl font-bold tracking-tight">Delete my account</h1>
      <p className="mt-2 text-muted">Signed in as {user.email}</p>
      <div className="mt-6 space-y-4">
        <div>
          <h2 className="font-semibold">What we delete</h2>
          <p className="mt-1 text-muted">
            Your login, your city and other details, your Tiffin Picks credits, your invite code and invites,
            your places on kitchen waitlists, open catering requests and photos you sent with a problem
            report.
          </p>
        </div>
        <div>
          <h2 className="font-semibold">What we keep</h2>
          <p className="mt-1 text-muted">
            A record of past orders and payments, which we need for tax and to pay kitchens, with your name,
            phone, address and delivery notes removed. Reviews you left stay on kitchen pages; they never
            showed your name.
          </p>
        </div>
        <p className="text-muted">This can&apos;t be undone. Credits you haven&apos;t used are lost.</p>
      </div>
      {running ? (
        <p role="status" className="mt-6 rounded-xl border border-line p-4">
          You have a plan that&apos;s still running. Cancel it from{" "}
          <Link href="/account" className="font-semibold text-brand underline">
            My orders
          </Link>{" "}
          or let it finish, then come back here.
        </p>
      ) : (
        <div className="mt-6">
          <DeleteAccountForm />
        </div>
      )}
    </div>
  );
}

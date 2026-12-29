import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomerWaitlistForm } from "@/components/forms/customer-waitlist-form";
import { launchCreditText } from "@/lib/marketplace/credits";
import { requireCustomer } from "@/server/account/auth";
import { cityOptions } from "@/server/cities";
import { creditRules } from "@/server/kitchens";
import { waitlistAccount } from "@/server/waitlist-account";
import { kitchensHref } from "@/lib/geo/where";

export const metadata: Metadata = { title: "Your city", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The second step of sign-up: the customer's city (and diets, emails, invite code). `?edit=1` to change it later. */
export default async function WelcomePage({ searchParams }: { searchParams: SearchParams }) {
  const { city, edit, login } = await searchParams;
  const next = `/account/welcome${typeof city === "string" ? `?city=${encodeURIComponent(city)}` : ""}`;
  await requireCustomer(next);
  const [account, cities, rules] = await Promise.all([waitlistAccount(), cityOptions(), creditRules()]);
  // Already registered (founder, 2026-12-24: "if I was already registered say i was registered already").
  // "Already signed up? Log in" lands here too: straight to their kitchens with a welcome back.
  if (account?.entry && edit !== "1") {
    redirect(
      `${kitchensHref(account.entry)}&${login === "1" || login === "google" ? "back" : "registered"}=1`,
    );
  }
  const known = typeof city === "string" && cities.some((c) => c.value === city) ? city : undefined;
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-16">
      <h1 className="text-3xl font-bold tracking-tight">
        {account?.entry ? "Your details" : "Where do you live?"}
      </h1>
      {login === "1" && !account?.entry && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-4">
          You&apos;re logged in as <strong>{account?.email}</strong>. This account hasn&apos;t picked a city
          yet (signing in to the kitchen portal or admin doesn&apos;t save one), so we ask once. Next time you
          go straight to your kitchens.
        </p>
      )}
      {login === "google" && !account?.entry && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-4">
          You&apos;re signed in with Google as <strong>{account?.email}</strong>. One last step: pick your
          city.
        </p>
      )}
      <p className="mt-2 mb-6 text-muted">
        We&apos;ll show you the kitchens that deliver to your city. No kitchens there yet? They show up as
        they join.
      </p>
      <CustomerWaitlistForm
        defaultCity={known}
        cities={cities}
        account={account}
        promo={launchCreditText(rules)}
      />
    </div>
  );
}

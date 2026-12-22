import type { Metadata } from "next";
import { CustomerLoginForm } from "@/components/account/login-form";
import { safeAccountNext } from "@/lib/marketplace/orders";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const { error, next } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 pt-10 pb-16">
      <div className="space-y-6 rounded-2xl border border-line p-6 shadow-sm sm:p-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
          <p className="mt-2 text-muted">
            See your orders, skip or pause meals. New here? Enter your email and we&apos;ll set up your
            account. No password needed.
          </p>
        </div>
        {error === "link" && (
          <p role="alert" className="rounded-xl border border-danger p-4 text-danger">
            That sign-in link is invalid or has expired. Please request a new one.
          </p>
        )}
        <CustomerLoginForm next={safeAccountNext(next)} />
      </div>
    </div>
  );
}

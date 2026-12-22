import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KitchenLoginForm } from "@/components/kitchen/forms";

export const metadata: Metadata = { title: "Sign in" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function KitchenLoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto mt-6 max-w-md space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Sign in to your kitchen</h1>
        <p className="mt-2 text-muted">
          New here? Enter your email and we&apos;ll set up your kitchen account. No password needed.
        </p>
      </div>
      <Suspense>
        <LinkError searchParams={searchParams} />
      </Suspense>
      <KitchenLoginForm />
      <p className="text-sm text-muted">
        Before you start, read{" "}
        <Link href="/vendors#permits" className="font-semibold text-brand underline">
          what you need for a food permit
        </Link>
        .
      </p>
    </div>
  );
}

async function LinkError({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  if (error !== "link") return null;
  return (
    <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
      That sign-in link is invalid or has expired. Please request a new one.
    </p>
  );
}

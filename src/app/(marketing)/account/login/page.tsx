import type { Metadata } from "next";
import { Suspense } from "react";
import { GoogleSignIn } from "@/components/account/google-button";
import { CustomerLoginForm } from "@/components/account/login-form";
import { SplitSignIn } from "@/components/account/split-sign-in";
import { safeAccountNext } from "@/lib/marketplace/orders";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const { error, next } = await searchParams;
  return (
    <SplitSignIn picture="/images/hero-desktop-1024.webp" line="Home-style meals from kitchens near you.">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
        <p className="mt-2 text-muted">
          Sign in to see your orders, skip or pause meals. New here? Enter your email and we&apos;ll set up
          your account. No password needed.
        </p>
      </div>
      {error === "link" && (
        <p role="alert" className="rounded-xl border border-danger p-4 text-danger">
          That sign-in link is invalid or has expired. Please request a new one.
        </p>
      )}
      {error === "google" && (
        <p role="alert" className="rounded-xl border border-danger p-4 text-danger">
          Google sign-in didn&apos;t work just now. Please try again, or use your email below.
        </p>
      )}
      <Suspense fallback={null}>
        <GoogleSignIn next={next ? safeAccountNext(next) : "/account/welcome?login=google"} />
      </Suspense>
      <CustomerLoginForm next={safeAccountNext(next)} />
    </SplitSignIn>
  );
}

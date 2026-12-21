import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-sm font-semibold text-brand">404</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">We couldn&apos;t find that page</h1>
        <p className="mt-4 text-lg text-muted">It may have moved, or the link may be mistyped.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark"
          >
            Go to the home page
          </Link>
          <Link
            href="/tiffin"
            className="inline-flex min-h-12 items-center rounded-xl border border-line px-5 font-semibold hover:border-ink"
          >
            Find your city
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

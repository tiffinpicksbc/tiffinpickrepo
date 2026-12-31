import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-cream">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/admin" aria-label="Tiffin Picks admin home">
            <Wordmark />
          </Link>
          <span className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-cream">Admin</span>
        </div>
        <nav aria-label="Admin" className="mx-auto max-w-6xl px-4">
          <ul className="scroll-row -mb-px flex gap-5 overflow-x-auto text-sm font-semibold">
            <li>
              <Link href="/admin" className="block border-b-2 border-transparent py-3 hover:border-ink">
                Demand
              </Link>
            </li>
            <li>
              <Link
                href="/admin/customers"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Customers
              </Link>
            </li>
            <li>
              <Link
                href="/admin/metrics"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Metrics
              </Link>
            </li>
            <li>
              <Link
                href="/admin/kitchens"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Kitchens
              </Link>
            </li>
            <li>
              <Link
                href="/admin/issues"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Issues
              </Link>
            </li>
            <li>
              <Link
                href="/admin/catering"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Catering
              </Link>
            </li>
            <li>
              <Link
                href="/admin/payouts"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Payouts
              </Link>
            </li>
            <li>
              <Link
                href="/admin/reconciliation"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Stripe check
              </Link>
            </li>
            <li>
              <Link
                href="/admin/terms"
                className="block border-b-2 border-transparent py-3 whitespace-nowrap hover:border-ink"
              >
                Terms and rules
              </Link>
            </li>
            <li>
              <Link
                href="/admin/rule-book"
                className="block border-b-2 border-transparent py-3 whitespace-nowrap hover:border-ink"
              >
                Rule book
              </Link>
            </li>
            <li>
              <Link
                href="/admin/site"
                className="block border-b-2 border-transparent py-3 whitespace-nowrap hover:border-ink"
              >
                Home page
              </Link>
            </li>
            <li>
              <Link
                href="/admin/tiffy"
                className="block border-b-2 border-transparent py-3 whitespace-nowrap hover:border-ink"
              >
                Tiffy
              </Link>
            </li>
            <li>
              <Link
                href="/admin/cities"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Cities
              </Link>
            </li>
            <li>
              <Link
                href="/admin/prospects"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Prospects
              </Link>
            </li>
            <li>
              <Link href="/admin/asked" className="block border-b-2 border-transparent py-3 hover:border-ink">
                Asked-for kitchens
              </Link>
            </li>
            <li>
              <Link
                href="/admin/communities"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Communities
              </Link>
            </li>
            <li>
              <Link
                href="/admin/plan-templates"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Plan templates
              </Link>
            </li>
            <li>
              <Link
                href="/admin/testing"
                className="block border-b-2 border-transparent py-3 hover:border-ink"
              >
                Testing
              </Link>
            </li>
          </ul>
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        {children}
      </main>
    </div>
  );
}

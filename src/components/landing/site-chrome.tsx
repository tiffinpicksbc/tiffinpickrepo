import Link from "next/link";
import { Suspense } from "react";
import { waitlistAccount } from "@/server/waitlist-account";
import { Wordmark } from "@/components/brand/logo";
import { site } from "@/lib/site";

const nav = [
  { href: "/demo", label: "Browse kitchens", mobile: false },
  { href: "/demo/compare", label: "Compare", mobile: false },
  { href: "/vendors", label: "For kitchens", mobile: false },
];

export function SiteHeader() {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:rounded focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" aria-label={`${site.name} home`} className="shrink-0">
          <Wordmark />
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-1 text-sm font-semibold whitespace-nowrap sm:gap-2">
            {nav.map((item) => (
              <li key={item.href} className={item.mobile ? undefined : "hidden md:block"}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-10 items-center rounded-lg px-2.5 hover:bg-cream"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Suspense fallback={<JoinLink />}>
                <HeaderAction />
              </Suspense>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

const buttonClass =
  "ml-1 inline-flex min-h-10 items-center rounded-lg bg-brand px-3.5 text-white hover:bg-brand-dark";

function JoinLink() {
  return (
    <Link href="/signup" className={buttonClass}>
      Sign up
    </Link>
  );
}

/** Someone signed in isn't asked to sign up again (founder, 2026-12-23). */
async function HeaderAction() {
  const account = await waitlistAccount();
  if (!account) return <JoinLink />;
  return (
    // "Kitchens" here repeated "Browse kitchens" beside it, and desktop had no way into the account (testing, 2026-12-24).
    <Link href="/account" className={buttonClass}>
      My account
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-cream">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.5fr]">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-xs text-sm text-muted">
            {site.tagline}, across {site.region}.
          </p>
        </div>
        <nav aria-label="Footer: customers" className="text-sm">
          <h2 className="font-semibold">For customers</h2>
          <ul className="mt-3 space-y-2 text-muted">
            <li>
              <Link href="/kitchens" className="hover:text-ink hover:underline">
                Browse kitchens
              </Link>
            </li>
            <li>
              <Link href="/kitchens/compare" className="hover:text-ink hover:underline">
                Compare kitchens
              </Link>
            </li>
            <li>
              <Link href="/demo" className="hover:text-ink hover:underline">
                Demo with sample kitchens
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-ink hover:underline">
                My orders
              </Link>
            </li>
            <li>
              <Link href="/catering" className="hover:text-ink hover:underline">
                Catering
              </Link>
            </li>
            <li>
              <Link href="/tiffin" className="hover:text-ink hover:underline">
                Cities we serve
              </Link>
            </li>
            <li>
              <Link href="/#faq" className="hover:text-ink hover:underline">
                FAQ
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Footer: kitchens and legal" className="text-sm">
          <h2 className="font-semibold">Company</h2>
          <ul className="mt-3 space-y-2 text-muted">
            <li>
              <Link href="/vendors" className="hover:text-ink hover:underline">
                For kitchens and caterers
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-ink hover:underline">
                Privacy policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-ink hover:underline">
                Terms
              </Link>
            </li>
          </ul>
        </nav>
        <div className="space-y-3 text-sm text-muted">
          <p>
            Questions?{" "}
            <a href={`mailto:${site.contactEmail}`} className="font-semibold text-ink underline">
              {site.contactEmail}
            </a>
          </p>
          <p>
            Tiffin Picks is a marketplace. Kitchens prepare and deliver their own food; we do not cook or
            deliver.
          </p>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted">
          © {copyrightYears()} {site.name}. Place names:{" "}
          <a href="https://www.geonames.org/" className="underline hover:text-ink">
            GeoNames
          </a>{" "}
          (
          <a href="https://creativecommons.org/licenses/by/4.0/" className="underline hover:text-ink">
            CC BY 4.0
          </a>
          ).
        </p>
      </div>
    </footer>
  );
}

/** "2026" this year, "2026–2027" from next year on: the year the site started, then the current year in Vancouver. */
function copyrightYears(now = new Date()): string {
  const year = Number(now.toLocaleDateString("en-CA", { year: "numeric", timeZone: "America/Vancouver" }));
  return year > 2026 ? `2026–${year}` : "2026";
}

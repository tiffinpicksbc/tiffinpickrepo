import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { site } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-cream/95">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:rounded focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:gap-4">
        <Link href="/" aria-label={`${site.name} home`}>
          <Wordmark />
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap sm:gap-4">
            <li>
              <Link href="/demo" className="underline-offset-4 hover:underline">
                Demo
              </Link>
            </li>
            <li>
              <Link href="/vendors" className="underline-offset-4 hover:underline">
                For kitchens
              </Link>
            </li>
            <li>
              <Link href="/#join" className="rounded-full bg-ink px-3.5 py-2 text-cream sm:px-4">
                Join<span className="hidden sm:inline"> waitlist</span>
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-ink text-cream">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div className="space-y-2">
          <p className="text-lg font-extrabold">{site.name}</p>
          <p className="text-sm text-cream/80">
            {site.tagline}, across {site.region}.
          </p>
        </div>
        <nav aria-label="Footer" className="text-sm">
          <ul className="space-y-2">
            <li>
              <Link href="/#how-it-works" className="hover:underline">
                How it works
              </Link>
            </li>
            <li>
              <Link href="/vendors" className="hover:underline">
                For kitchens and caterers
              </Link>
            </li>
            <li>
              <Link href="/#faq" className="hover:underline">
                FAQ
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:underline">
                Privacy policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:underline">
                Terms
              </Link>
            </li>
          </ul>
        </nav>
        <div className="space-y-2 text-sm text-cream/80">
          <p>
            Questions?{" "}
            <a href={`mailto:${site.contactEmail}`} className="text-cream underline">
              {site.contactEmail}
            </a>
          </p>
          <p>
            Tiffin Picks is a marketplace. Kitchens prepare and deliver their own food; we do not cook or
            deliver.
          </p>
          <p>© {site.name}</p>
        </div>
      </div>
    </footer>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/logo";
import { TranslateBar } from "@/components/kitchen/translate-bar";

export const metadata: Metadata = {
  title: { default: "Kitchen portal", template: "%s · Kitchen portal · Tiffin Picks" },
  robots: { index: false, follow: false },
};

export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-cream">
      <header className="border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/kitchen" aria-label="Tiffin Picks kitchen portal home">
            <Wordmark />
          </Link>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
            Kitchen portal
          </span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-4xl px-4 py-8">
        <Suspense fallback={null}>
          <TranslateBar />
        </Suspense>
        {children}
      </main>
    </div>
  );
}

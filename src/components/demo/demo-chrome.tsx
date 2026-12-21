import Link from "next/link";
import { cn } from "@/lib/cn";

/** Shown at the top of every demo page so nobody mistakes the sample kitchens for real ones. */
export function DemoNotice() {
  return (
    <p role="note" className="rounded-xl border-2 border-dashed border-saffron bg-surface p-4 text-sm">
      <strong>Demo.</strong> These kitchens, people and prices are made up to show how Tiffin Picks will work.
      They are not real businesses, and ordering is not open yet.
    </p>
  );
}

const views = [
  { key: "customer", href: "/demo", label: "I want tiffin" },
  { key: "kitchen", href: "/demo/kitchen-dashboard", label: "I run a kitchen" },
] as const;

/** Switches between what a customer sees and what a kitchen owner sees. */
export function DemoSwitcher({ current }: { current: (typeof views)[number]["key"] }) {
  return (
    <nav aria-label="Demo views">
      <ul className="inline-flex rounded-full border-2 border-ink p-1">
        {views.map((v) => (
          <li key={v.key}>
            <Link
              href={v.href}
              aria-current={v.key === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full px-4 font-semibold sm:px-5",
                v.key === current ? "bg-ink text-cream" : "hover:underline",
              )}
            >
              {v.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SampleBadge() {
  return (
    <span className="rounded-full bg-line px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase">
      Sample
    </span>
  );
}

export function DietTags({ diets }: { diets: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Diets">
      {diets.map((d) => (
        <li key={d} className="rounded-full bg-turmeric-soft px-2.5 py-0.5 text-sm font-medium">
          {d}
        </li>
      ))}
    </ul>
  );
}

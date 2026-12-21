import Link from "next/link";
import { cn } from "@/lib/cn";

/** Shown at the top of every demo page so nobody mistakes the sample kitchens for real ones. */
export function DemoNotice({ className }: { className?: string }) {
  return (
    <p
      role="note"
      className={cn(
        "flex items-start gap-2.5 rounded-xl bg-turmeric-soft px-4 py-3 text-sm text-ink",
        className,
      )}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#9a6700]">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 9v5M10 6.2v.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>
        <strong>Preview with sample data.</strong> These kitchens, people and prices are made up. Ordering is
        not open yet.
      </span>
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
      <ul className="inline-flex rounded-xl bg-cream p-1">
        {views.map((v) => (
          <li key={v.key}>
            <Link
              href={v.href}
              aria-current={v.key === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold",
                v.key === current ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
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

export function SampleBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "rounded-md bg-ink/80 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase",
        className,
      )}
    >
      Sample
    </span>
  );
}

export function DietTags({ diets }: { diets: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Diets">
      {diets.map((d) => (
        <li key={d} className="rounded-md bg-cream px-2 py-0.5 text-xs font-medium text-muted">
          {d}
        </li>
      ))}
    </ul>
  );
}

/** The familiar Indian food mark: a green dot for vegetarian, a brown triangle for non-vegetarian. */
export function DietMark({ veg, className }: { veg: boolean; className?: string }) {
  const colour = veg ? "#2f8a3e" : "#8a3b12";
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <rect x="1" y="1" width="14" height="14" rx="2" fill="#fff" stroke={colour} strokeWidth="1.6" />
      {veg ? <circle cx="8" cy="8" r="3.6" fill={colour} /> : <path d="M8 4.2 12 11.4H4z" fill={colour} />}
    </svg>
  );
}

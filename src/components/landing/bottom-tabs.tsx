"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Phones get an app-style tab bar at the bottom (founder, 2026-12-23: "it should look like an app"). Wider screens
 * keep the header links instead. Four places a customer goes most; the current one is marked for screen readers too.
 */
const TABS = [
  { href: "/", label: "Home", icon: "home", match: (p: string) => p === "/" },
  {
    href: "/kitchens",
    label: "Kitchens",
    icon: "bowl",
    match: (p: string) => p.startsWith("/kitchens") || p.startsWith("/demo"),
  },
  {
    href: "/catering",
    label: "Catering",
    icon: "dome",
    match: (p: string) => p.startsWith("/catering") || p.startsWith("/account/catering"),
  },
  {
    href: "/account",
    label: "My orders",
    icon: "bag",
    match: (p: string) => p.startsWith("/account") && !p.startsWith("/account/catering"),
  },
] as const;

export function BottomTabs() {
  const path = usePathname() ?? "/";
  return (
    <nav
      aria-label="App"
      className="bottom-tabs fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden print:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((t) => {
          const current = t.match(path);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={current ? "page" : undefined}
                className={`press flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  current ? "text-brand" : "text-muted"
                }`}
              >
                <TabIcon name={t.icon} filled={current} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TabIcon({ name, filled }: { name: (typeof TABS)[number]["icon"]; filled: boolean }) {
  const fill = filled ? "currentColor" : "none";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {name === "home" && (
        <path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5Z" fill={fill} />
      )}
      {name === "bowl" && (
        <>
          <path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" fill={fill} />
          <path d="M9 7.5c0-1.5 1.5-1.5 1.5-3M13.5 7.5c0-1.5 1.5-1.5 1.5-3" />
        </>
      )}
      {name === "dome" && (
        <>
          <path d="M4 16a8 8 0 0 1 16 0Z" fill={fill} />
          <path d="M2.5 19h19M12 6V4.5" />
        </>
      )}
      {name === "bag" && (
        <>
          <path d="M5 8h14l-1 12H6Z" fill={fill} />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </>
      )}
    </svg>
  );
}

import { cn } from "@/lib/cn";

/** Stacked tiffin tiers with a carry handle. Decorative: pair with visible text. */
export function TiffinMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <path d="M11 6.5a5 5 0 0 1 10 0" fill="none" stroke="#1f1b16" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="6" y="8" width="20" height="6.5" rx="2.5" fill="#e8a317" stroke="#1f1b16" strokeWidth="1.6" />
      <rect
        x="6"
        y="15.5"
        width="20"
        height="6.5"
        rx="2.5"
        fill="#e8a317"
        stroke="#1f1b16"
        strokeWidth="1.6"
      />
      <rect x="6" y="23" width="20" height="6.5" rx="2.5" fill="#e8a317" stroke="#1f1b16" strokeWidth="1.6" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-xl font-extrabold tracking-tight", className)}>
      <TiffinMark />
      <span>
        Tiffin <span className="text-saffron">Picks</span>
      </span>
    </span>
  );
}

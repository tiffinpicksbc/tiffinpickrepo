/**
 * A stacked steel tiffin carrier, one tier per part of the meal, each labelled with what's in it. The landing
 * page's one illustration: it shows what a tiffin is before any words do.
 */
const FOOD = ["#c4621d", "#b8892c", "#e2bd7f", "#f1ece0"] as const;

export function TiffinCarrier({ items, id }: { items: readonly string[]; id: string }) {
  const tiers = items.slice(0, 4);
  const top = 92;
  const h = 64;
  const gap = 8;
  const bottom = top + tiers.length * (h + gap) - gap;
  return (
    <svg
      viewBox={`0 0 420 ${bottom + 30}`}
      role="img"
      aria-label={`A steel tiffin carrier with ${tiers.join(", ")}`}
      className="h-auto w-full"
    >
      <defs>
        <linearGradient id={`${id}-steel`} x1="0" x2="1">
          <stop offset="0" stopColor="#8d979d" />
          <stop offset="0.28" stopColor="#eef1f3" />
          <stop offset="0.55" stopColor="#c3cacf" />
          <stop offset="1" stopColor="#7f898f" />
        </linearGradient>
      </defs>
      {/* Handle and the side rods that hold the tiers together. */}
      <path
        d="M78 78 C78 18 194 18 194 78"
        fill="none"
        stroke="#7f898f"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <rect x="40" y="70" width="8" height={bottom - 60} rx="4" fill="#7f898f" />
      <rect x="224" y="70" width="8" height={bottom - 60} rx="4" fill="#7f898f" />
      <rect x="52" y="66" width="168" height="18" rx="9" fill={`url(#${id}-steel)`} stroke="#6f797f" />
      {tiers.map((item, i) => {
        const y = top + i * (h + gap);
        return (
          <g key={item}>
            <rect x="52" y={y} width="168" height={h} rx="10" fill={`url(#${id}-steel)`} stroke="#6f797f" />
            {/* The food just showing under each tier's rim. */}
            <rect x="60" y={y + 4} width="152" height="7" rx="3.5" fill={FOOD[i]} />
            <path d={`M52 ${y + 18} H220`} stroke="#6f797f" strokeOpacity="0.45" />
            <path d={`M232 ${y + h / 2} H262`} stroke="#5f6a71" strokeWidth="1.5" />
            <text
              x="272"
              y={y + h / 2 + 7}
              fill="#1c1b19"
              style={{ fontFamily: "var(--font-sans)", fontSize: 20, fontWeight: 600 }}
            >
              {item}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

import { cn } from "@/lib/cn";

// A drawn, top-down thali for sample kitchens, built from the dishes on their menu. Decorative:
// the dishes are always listed in text nearby. Real kitchens will upload their own photos.

const DISH_COLOURS: [RegExp, string][] = [
  [/palak|saag|methi|sarson|green|hariyali/i, "#5d7f2e"],
  [/rajma|chole|chana|kala|black/i, "#7a3418"],
  [/butter|makhani|tikka|paneer|korma|chicken|mutton|egg|fish|biryani/i, "#d0612a"],
  [/raita|curd|dahi|chaas|kheer/i, "#f3eee4"],
  [/sambar|rasam|kadhi|dal|daal|lentil|kootu/i, "#e2a93b"],
  [/aloo|gobi|bhindi|sabzi|mix|veg|poriyal|tameta|bhaji/i, "#c98a2e"],
];
const FALLBACK = ["#e2a93b", "#d0612a", "#5d7f2e"];

const BACKDROPS = ["#efe4d2", "#e3ebe3", "#efdfd7", "#e2e7ee", "#ece6d8", "#e8e1ec"];

function curryColours(menu: readonly string[]) {
  const colours: string[] = [];
  for (const item of menu) {
    if (/roti|rotli|naan|paratha|rice|pulao|salad|dosa|idli|chapati/i.test(item)) continue;
    const match = DISH_COLOURS.find(([re]) => re.test(item));
    const colour = match?.[1] ?? FALLBACK[colours.length % FALLBACK.length];
    if (!colours.includes(colour)) colours.push(colour);
    if (colours.length === 3) break;
  }
  while (colours.length < 3) colours.push(FALLBACK.find((c) => !colours.includes(c)) ?? "#e2a93b");
  return colours;
}

function hash(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function ThaliArt({
  id,
  menu,
  className,
}: {
  /** Unique per page, used for SVG gradient ids. */
  id: string;
  menu: readonly string[];
  className?: string;
}) {
  const [a, b, c] = curryColours(menu);
  const backdrop = BACKDROPS[hash(id) % BACKDROPS.length];
  const plate = `${id}-plate`;
  const bowl = `${id}-bowl`;
  const shade = `${id}-shade`;
  const bowls = [
    { x: 118, y: 72, fill: a },
    { x: 172, y: 58, fill: b },
    { x: 224, y: 78, fill: c },
  ];

  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={cn("block h-full w-full", className)}
    >
      <defs>
        <radialGradient id={plate} cx="45%" cy="40%" r="65%">
          <stop offset="0" stopColor="#fbfbfc" />
          <stop offset="0.7" stopColor="#dfe2e6" />
          <stop offset="1" stopColor="#b9bec5" />
        </radialGradient>
        <radialGradient id={bowl} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset="1" stopColor="#a9afb7" />
        </radialGradient>
        <radialGradient id={shade} cx="50%" cy="50%" r="50%">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </radialGradient>
      </defs>

      <rect width="320" height="200" fill={backdrop} />
      {/* napkin and spoon for depth */}
      <rect
        x="-20"
        y="138"
        width="110"
        height="90"
        rx="8"
        fill="#fff"
        opacity="0.55"
        transform="rotate(-14 30 180)"
      />
      <ellipse cx="166" cy="110" rx="112" ry="104" fill="#000" opacity="0.1" />
      <circle cx="160" cy="102" r="106" fill={`url(#${plate})`} />
      <circle cx="160" cy="102" r="92" fill="none" stroke="#c4c9cf" strokeWidth="1.5" />

      {bowls.map((w, i) => (
        <g key={i}>
          <circle cx={w.x + 3} cy={w.y + 4} r="29" fill="#000" opacity="0.12" />
          <circle cx={w.x} cy={w.y} r="29" fill={`url(#${bowl})`} />
          <circle cx={w.x} cy={w.y} r="23" fill={w.fill} />
          <circle cx={w.x} cy={w.y} r="23" fill={`url(#${shade})`} />
          <ellipse cx={w.x - 8} cy={w.y - 9} rx="7" ry="3.5" fill="#fff" opacity="0.28" />
          {w.fill !== "#f3eee4" && (
            <>
              <circle cx={w.x + 6} cy={w.y + 3} r="2.2" fill="#3f6b1f" />
              <circle cx={w.x - 3} cy={w.y + 8} r="1.8" fill="#3f6b1f" />
              <circle cx={w.x + 10} cy={w.y - 6} r="1.6" fill="#fff6e0" opacity="0.8" />
            </>
          )}
        </g>
      ))}

      {/* rice */}
      <ellipse cx="128" cy="140" rx="40" ry="30" fill="#fbf8f0" />
      <ellipse cx="128" cy="140" rx="40" ry="30" fill={`url(#${shade})`} opacity="0.5" />
      {[...Array(14)].map((_, i) => (
        <ellipse
          key={i}
          cx={100 + ((i * 37) % 56)}
          cy={126 + ((i * 23) % 28)}
          rx="3.2"
          ry="1.1"
          fill="#e9e2d0"
          transform={`rotate(${(i * 47) % 180} ${100 + ((i * 37) % 56)} ${126 + ((i * 23) % 28)})`}
        />
      ))}

      {/* rotis */}
      <circle cx="206" cy="142" r="34" fill="#d9ad69" />
      <circle cx="200" cy="138" r="34" fill="#e8c587" />
      <circle cx="200" cy="138" r="34" fill={`url(#${shade})`} opacity="0.6" />
      {[
        [188, 128],
        [210, 146],
        [196, 152],
        [214, 126],
        [182, 146],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.5 + (i % 2)} fill="#a8692c" opacity="0.55" />
      ))}

      {/* salad: onion rings, cucumber and lemon */}
      <circle cx="254" cy="128" r="10" fill="#f6f1f4" stroke="#b25a86" strokeWidth="2" />
      <circle cx="262" cy="144" r="8" fill="#cfe3a8" stroke="#5f8a2d" strokeWidth="2" />
      <path d="M240 146 a9 9 0 0 1 18 0 z" fill="#f2d64b" stroke="#d9b62c" strokeWidth="1.5" />
    </svg>
  );
}

import type { CSSProperties } from "react";
import { Tiffin3D } from "./tiffin-3d";

/**
 * "How it works" as a scroll story (founder, 2026-12-23): a steel tiffin stays in view while the four steps scroll
 * past. It opens as you scroll, its tiers lift apart to show dal, sabzi and rice, rotis and a chilli float out with
 * the steam, then everything packs back in and the lid clips shut. Plain CSS scroll-driven animations and an inline
 * SVG: no JavaScript. Browsers without scroll-driven animations, and people who ask for reduced motion, see the
 * tiffin open, still. The steps are plain text, so the page reads the same either way.
 */
const STEPS = [
  {
    title: "You order",
    body: "Compare kitchens, pick a trial meal or a plan, and pay. The order goes straight to the kitchen.",
  },
  {
    title: "The kitchen accepts",
    body: "It confirms your order and cooks it fresh. If it can't take it, you get a full refund.",
  },
  {
    title: "Your meals are scheduled",
    body: "Each meal gets its day and delivery window. Skip or pause ahead of time.",
  },
  {
    title: "Tiffin at your door",
    body: "The kitchen brings it on your days, in your window, and marks each meal delivered.",
  },
] as const;

export function ScrollTiffin() {
  return (
    <div className="st mt-8 lg:grid lg:grid-cols-2 lg:gap-12">
      <div aria-hidden="true" className="st-stage">
        <div>
          <TiffinArt />
          <Tiffin3D />
          {/* how far through the four steps you are */}
          <div className="st-progress mx-auto mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-line">
            <div className="st-progress-bar h-full origin-left rounded-full bg-brand" />
          </div>
        </div>
      </div>
      <ol className="st-steps">
        {STEPS.map((s) => (
          <li key={s.title} className="st-step">
            <div className="st-step-text">
              <h3 className="font-display text-3xl leading-tight">{s.title}</h3>
              <p className="mt-2 text-lg text-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Where a floating piece of food sits when the tiffin is open; when closed it shrinks back into the middle. */
function floatStyle(x: number, y: number): CSSProperties {
  return { "--dx": `${120 - x}px`, "--dy": `${150 - y}px` } as CSSProperties;
}

const TIER_BODY = (y: number) => `M60 ${y} L60 ${y + 46} A60 12 0 0 0 180 ${y + 46} L180 ${y} Z`;

function Tier({ y, food, className }: { y: number; food: React.ReactNode; className?: string }) {
  return (
    <g className={className}>
      <path d={TIER_BODY(y)} fill="url(#st-steel)" stroke="#5f6a71" strokeWidth="1.2" />
      <path d={`M60 ${y + 30} A60 12 0 0 0 180 ${y + 30}`} fill="none" stroke="#8c979e" strokeWidth="1" />
      <ellipse cx="120" cy={y} rx="60" ry="12" fill="#e9edf0" stroke="#5f6a71" strokeWidth="1.2" />
      {food}
    </g>
  );
}

function TiffinArt() {
  return (
    <svg viewBox="-24 -80 288 350" className="st-art h-64 w-auto sm:h-72 lg:hidden">
      <defs>
        <linearGradient id="st-steel" x1="0" x2="1">
          <stop offset="0" stopColor="#aab4ba" />
          <stop offset=".45" stopColor="#f1f4f6" />
          <stop offset=".7" stopColor="#d3d9dd" />
          <stop offset="1" stopColor="#9aa5ac" />
        </linearGradient>
      </defs>

      {/* shadow on the table */}
      <ellipse cx="120" cy="258" rx="78" ry="10" fill="#18181b" fillOpacity=".08" />

      {/* bottom tier: rice */}
      <Tier
        y={200}
        food={
          <g>
            <ellipse cx="120" cy="200" rx="54" ry="9" fill="#f7f2e6" />
            <path
              d="M92 199 l4 1 M104 196 l4 -1 M116 201 l4 1 M128 197 l4 0 M140 200 l4 -1 M110 203 l3 1 M134 203 l4 0"
              stroke="#e3d7bd"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        }
      />
      {/* middle tier: dal with tempering and coriander */}
      <Tier
        className="st-tier-mid"
        y={154}
        food={
          <g>
            <ellipse cx="120" cy="154" rx="54" ry="9" fill="#e2a624" />
            <ellipse cx="112" cy="152" rx="26" ry="4" fill="#efc04c" />
            <circle cx="100" cy="155" r="1.4" fill="#7a3b12" />
            <circle cx="126" cy="151" r="1.4" fill="#7a3b12" />
            <circle cx="141" cy="156" r="1.4" fill="#7a3b12" />
            <path
              d="M108 157 l3 -2 M134 153 l3 2 M118 150 l3 1"
              stroke="#3f8a2a"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        }
      />
      {/* top tier: sabzi */}
      <Tier
        className="st-tier-top"
        y={108}
        food={
          <g>
            <ellipse cx="120" cy="108" rx="54" ry="9" fill="#6f8f2c" />
            <circle cx="98" cy="107" r="3.2" fill="#f0c35b" />
            <circle cx="113" cy="111" r="3.2" fill="#f0c35b" />
            <circle cx="129" cy="105" r="3.2" fill="#f0c35b" />
            <circle cx="144" cy="109" r="3.2" fill="#f0c35b" />
            <circle cx="106" cy="104" r="2" fill="#d9662b" />
            <circle cx="137" cy="112" r="2" fill="#d9662b" />
            <path
              d="M120 109 l3 -2 M90 110 l3 1 M150 106 l3 1"
              stroke="#2f6b1f"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        }
      />

      {/* steam over the open tiffin */}
      <g
        className="st-steam"
        fill="none"
        stroke="#9aa5ac"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity=".7"
      >
        <path className="st-drift" d="M100 40 q-7 -10 0 -20 q7 -10 0 -20" />
        <path className="st-drift st-drift-2" d="M120 34 q-7 -10 0 -20 q7 -10 0 -20" />
        <path className="st-drift st-drift-3" d="M140 40 q-7 -10 0 -20 q7 -10 0 -20" />
      </g>

      {/* lid, handle and the side clamps, lifted off while open */}
      <g className="st-lid">
        <path
          d="M78 84 C78 38 162 38 162 84"
          fill="none"
          stroke="#5f6a71"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M56 92 V246 M184 92 V246" stroke="#7d888f" strokeWidth="4" strokeLinecap="round" />
        <path d="M52 92 H60 M180 92 H188" stroke="#5f6a71" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M58 108 Q60 82 120 80 Q180 82 182 108 A62 13 0 0 1 58 108 Z"
          fill="url(#st-steel)"
          stroke="#5f6a71"
          strokeWidth="1.2"
        />
        <ellipse cx="120" cy="80" rx="9" ry="4" fill="#c8ced2" stroke="#5f6a71" />
      </g>

      {/* food floating out */}
      <g className="st-float" style={floatStyle(36, 20)}>
        <g className="st-bob st-bob-1">
          <ellipse
            cx="36"
            cy="20"
            rx="26"
            ry="9"
            fill="#e6bf7f"
            stroke="#b98a45"
            transform="rotate(-14 36 20)"
          />
          <circle cx="28" cy="20" r="2.2" fill="#a8652a" />
          <circle cx="44" cy="17" r="1.8" fill="#a8652a" />
        </g>
      </g>
      <g className="st-float" style={floatStyle(206, 64)}>
        <g className="st-bob st-bob-2">
          <ellipse
            cx="206"
            cy="64"
            rx="24"
            ry="8"
            fill="#e9c48a"
            stroke="#b98a45"
            transform="rotate(16 206 64)"
          />
          <circle cx="200" cy="62" r="2" fill="#a8652a" />
          <circle cx="213" cy="67" r="1.6" fill="#a8652a" />
        </g>
      </g>
      <g className="st-float" style={floatStyle(212, 150)}>
        <g className="st-bob st-bob-3">
          <path
            d="M196 156 q14 -2 26 -14"
            fill="none"
            stroke="#3f8a2a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M222 142 l4 -4" stroke="#2f6b1f" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>
      <g className="st-float" style={floatStyle(214, 214)}>
        <g className="st-bob st-bob-1">
          <path d="M204 220 q8 -18 22 -10 q-6 16 -22 10 Z" fill="#4f9a35" />
          <path d="M205 219 l18 -8" stroke="#2f6b1f" strokeWidth="1" />
        </g>
      </g>

      {/* step 3: the meals get their days */}
      <g className="st-tag">
        <path d="M184 150 L192 150" stroke="#5f6a71" strokeWidth="1.5" />
        <rect x="192" y="126" width="68" height="56" rx="8" fill="#fff" stroke="#5f6a71" strokeWidth="1.2" />
        <path d="M192 134 a8 8 0 0 1 8 -8 h52 a8 8 0 0 1 8 8 v8 h-68 Z" fill="#0e6b4f" />
        <text x="226" y="139" fill="#fff" fontSize="12" fontWeight="700" textAnchor="middle">
          Mon–Fri
        </text>
        {[0, 1, 2, 3, 4].map((d) => (
          <circle key={d} cx={202 + d * 12} cy="155" r="4" fill="#0e6b4f" />
        ))}
        {[0, 1, 2, 3, 4].map((d) => (
          <circle key={d} cx={202 + d * 12} cy="168" r="4" fill="#c8ced2" />
        ))}
      </g>

      {/* step 4: delivered */}
      <g className="st-done">
        <circle cx="178" cy="98" r="17" fill="#0e6b4f" stroke="#fff" strokeWidth="3" />
        <path
          d="M170 98.5 l5.5 5.5 L186.5 92"
          fill="none"
          stroke="#fff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* labels for the open tiers (the "exploded view"); they sit beside the tiers' open positions */}
      <g className="st-labels" fill="#18181b" fontSize="19" fontWeight="600" textAnchor="end">
        {(
          [
            ["Sabzi", 71],
            ["Dal", 147],
            ["Rice", 223],
          ] as const
        ).map(([label, y]) => (
          <g key={label}>
            <text x="40" y={y + 6}>
              {label}
            </text>
            <path d={`M44 ${y} H58`} stroke="#5f6a71" strokeWidth="1.2" />
          </g>
        ))}
      </g>
    </svg>
  );
}

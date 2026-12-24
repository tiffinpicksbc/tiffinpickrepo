import type { CSSProperties, ReactNode } from "react";

/**
 * The desktop "How it works" tiffin in 3D (founder, 2026-12-24: "why desktop 3d is still to do?"). Plain CSS 3D, no
 * library: each tier is a real cylinder of shaded faces, with the food on its top. As you scroll, the same timeline as
 * the phone version (`--st`) opens the lid, lifts the tiers apart, turns the handle, clamps and food a full circle
 * (the steel stays lit from one side, so it reads as the tiffin turning under a light), then packs it shut. Without
 * scroll-driven animations, or with reduced motion, it shows open and still. Decorative: `aria-hidden` on the stage.
 */
const R = 112; // radius
const H = 74; // tier height
const FACES = 24;
const STEP = 360 / FACES;
const FACE_W = 2 * R * Math.tan(((STEP / 2) * Math.PI) / 180) + 1.5;
const APOTHEM = R * Math.cos(((STEP / 2) * Math.PI) / 180);

/** Steel lit from the front left, with a soft highlight: fixed to the viewer, so it never turns with the scroll. */
function faceLight(deg: number): string {
  const a = ((deg + 180) % 360) - 180;
  const rad = (x: number) => (x * Math.PI) / 180;
  const diffuse = Math.max(0, Math.cos(rad(a + 35)));
  const shine = Math.max(0, Math.cos(rad(a + 22))) ** 24;
  const l = Math.min(97, 50 + 36 * diffuse + 12 * shine);
  return `hsl(204 9% ${l.toFixed(1)}%)`;
}

function Cylinder({ height, groove = 64 }: { height: number; groove?: number }) {
  return (
    <>
      {Array.from({ length: FACES }, (_, i) => {
        const deg = i * STEP;
        return (
          <span
            key={i}
            className="t3-face"
            style={{
              width: FACE_W,
              height,
              left: R - FACE_W / 2,
              // a pressed groove near the bottom, like a real steel tier
              background: `linear-gradient(transparent ${groove}%, rgb(40 48 54 / 0.16) ${groove}% ${groove + 3}%, transparent ${groove + 3}%), ${faceLight(deg)}`,
              transform: `rotateY(${deg}deg) translateZ(${APOTHEM}px)`,
            }}
          />
        );
      })}
    </>
  );
}

/** A flat disc lying on the tier at height `y`, its centre on the tiffin's axis. */
function Disc({
  y,
  className,
  children,
  style,
}: {
  y: number;
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`t3-disc ${className ?? ""}`}
      style={{ width: 2 * R, height: 2 * R, left: 0, top: y - R, ...style }}
    >
      {children}
    </div>
  );
}

function Tier({ y, food, className }: { y: number; food: ReactNode; className?: string }) {
  return (
    <div className={`t3-part ${className ?? ""}`} style={{ top: y, width: 2 * R, height: H, left: -R }}>
      <Cylinder height={H} />
      <Disc y={0} className="t3-rim">
        <div className="t3-food">
          <div className="t3-spin">{food}</div>
        </div>
      </Disc>
    </div>
  );
}

/** Food on a tier's top, seen from above. Positions are percentages of the dish. */
function Bits({ items }: { items: readonly (readonly [number, number, number, string])[] }) {
  return (
    <>
      {items.map(([x, y, size, color], i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, background: color }}
        />
      ))}
    </>
  );
}

const SABZI = [
  [22, 30, 9, "#f0c35b"],
  [48, 20, 9, "#f0c35b"],
  [70, 38, 9, "#f0c35b"],
  [34, 62, 9, "#f0c35b"],
  [60, 66, 9, "#f0c35b"],
  [40, 40, 6, "#d9662b"],
  [66, 54, 6, "#d9662b"],
  [26, 50, 5, "#2f6b1f"],
  [54, 46, 5, "#2f6b1f"],
  [76, 60, 5, "#2f6b1f"],
] as const;
const DAL = [
  [30, 34, 4, "#7a3b12"],
  [58, 28, 4, "#7a3b12"],
  [66, 60, 4, "#7a3b12"],
  [38, 64, 4, "#7a3b12"],
  [46, 44, 7, "#3f8a2a"],
  [24, 52, 6, "#3f8a2a"],
  [70, 42, 6, "#3f8a2a"],
] as const;
const RICE = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.4;
  const r = 8 + ((i * 37) % 34);
  return [50 + r * Math.cos(a), 50 + r * Math.sin(a), 4, "#e6dcc4"] as const;
});

export function Tiffin3D() {
  const stack = 3 * H;
  return (
    <div className="t3-scene hidden lg:block" style={{ width: 2 * R + 300, height: 560 }}>
      <div className="t3-obj">
        {/* bottom up: rice, dal, sabzi, so each tier's food sits under the one above */}
        <div
          className="t3-shadow"
          style={{ width: 2 * R + 40, height: 2 * R + 40, left: -R - 20, top: stack - R - 20 - H }}
        />
        <Tier
          y={H}
          food={
            <div
              className="t3-dish"
              style={{ background: "radial-gradient(circle at 40% 38%, #fffaf0, #f2ead6)" }}
            >
              <Bits items={RICE} />
            </div>
          }
        />
        <Tier
          y={0}
          className="t3-tier-mid"
          food={
            <div
              className="t3-dish"
              style={{ background: "radial-gradient(circle at 42% 40%, #f1c450, #dc9c1c)" }}
            >
              <Bits items={DAL} />
            </div>
          }
        />
        <Tier
          y={-H}
          className="t3-tier-top"
          food={
            <div
              className="t3-dish"
              style={{ background: "radial-gradient(circle at 40% 40%, #86a83a, #5f7f24)" }}
            >
              <Bits items={SABZI} />
            </div>
          }
        />
        <div className="st-steam t3-steam" style={{ top: -H - 72 }}>
          <span className="t3-wisp st-drift" />
          <span className="t3-wisp st-drift st-drift-2" />
          <span className="t3-wisp st-drift st-drift-3" />
        </div>
        {/* lid, with the handle and side clamps, which turn as you scroll */}
        <div className="t3-part t3-lid" style={{ top: -H - 26, width: 2 * R, height: 26, left: -R }}>
          <Cylinder height={26} groove={200} />
          <Disc y={0} className="t3-dome" />
          <div className="t3-frame" style={{ left: R, top: 0 }}>
            <div className="t3-handle" style={{ width: R * 1.3, left: -R * 0.65, top: -76, height: 82 }} />
            {[-1, 1].map((side) => (
              <div
                key={side}
                className="t3-bar"
                style={{ left: side * (R + 9) - 3, top: -6, height: stack + 26 }}
              >
                <span />
                <span style={{ transform: "rotateY(90deg)" }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* labels beside the open tiers */}
      <div className="st-labels t3-labels">
        <span style={{ top: "29%" }}>Sabzi</span>
        <span style={{ top: "50%" }}>Dal</span>
        <span style={{ top: "71%" }}>Rice</span>
      </div>

      {/* step 3: the meals get their days */}
      <div className="st-tag t3-tag">
        <div className="rounded-t-lg bg-brand px-3 py-1 text-center text-sm font-bold text-white">
          Mon–Fri
        </div>
        <div className="grid grid-cols-5 gap-1.5 p-2.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`size-2.5 rounded-full ${i < 5 ? "bg-brand" : "bg-line"}`} />
          ))}
        </div>
      </div>

      {/* step 4: delivered */}
      <div className="st-done t3-done">
        <svg viewBox="0 0 40 40" className="size-11">
          <circle cx="20" cy="20" r="18" fill="#0e6b4f" stroke="#fff" strokeWidth="3" />
          <path
            d="M12 20.5 l5.5 5.5 L28.5 14"
            fill="none"
            stroke="#fff"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

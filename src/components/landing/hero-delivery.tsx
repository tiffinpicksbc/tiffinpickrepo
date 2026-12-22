/**
 * The landing page's first picture, animated with CSS only (styles in globals.css, `.hd-*`): someone taps Order on
 * their phone, the order reaches a home kitchen, the kitchen cooks and packs a steel tiffin, its own car takes it to
 * the customer's door, the door opens and the phone says Delivered. One 12-second loop; people who ask for reduced
 * motion see the last frame, still. The car is unnamed on purpose: kitchens deliver, Tiffin Picks does not.
 * The rolling-wheel timing is adapted from Depot, a free piece by Code and Chill (codeandchill.store/components/depot).
 */
const CAR_BODY =
  "M4 34 L4 22 Q4 18 9 17 L26 15 L38 5 Q40 3 44 3 L70 3 Q74 3 77 6 L88 16 L96 18 Q100 19 100 24 L100 34 Z";

function Tiffin({ className }: { className: string }) {
  return (
    <g className={className}>
      <path d="M-5 -9 L-5 -12 Q0 -15 5 -12 L5 -9" fill="none" stroke="#5f6a71" strokeWidth="1.6" />
      <rect x="-9" y="-9" width="18" height="18" rx="3" fill="#dfe4e7" stroke="#5f6a71" strokeWidth="1.2" />
      <path d="M-9 -3 L9 -3 M-9 3 L9 3" stroke="#5f6a71" strokeWidth="1.2" />
    </g>
  );
}

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 36.5)`}>
      <g className="hd-wheel">
        <circle r="7.5" fill="#151a1e" />
        <circle r="4.2" fill="#c8ced2" />
        <path
          d="M0 -4.2 L0 4.2 M-3.64 -2.1 L3.64 2.1 M-3.64 2.1 L3.64 -2.1"
          stroke="#151a1e"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

export function HeroDelivery() {
  return (
    <svg
      viewBox="0 0 480 320"
      role="img"
      aria-label="Someone orders a tiffin on their phone, a home kitchen cooks and packs it, and the kitchen's car delivers it to their door."
      className="hd h-auto w-full"
    >
      {/* sky and ground */}
      <rect x="0" y="0" width="480" height="320" rx="24" fill="#e7f2ed" />
      <rect x="0" y="262" width="480" height="58" fill="#d5dadd" />
      <path d="M0 262 H480" stroke="#5f6a71" strokeWidth="1.5" />
      <path
        d="M20 292 H60 M110 292 H150 M200 292 H240 M290 292 H330 M380 292 H420"
        stroke="#fff"
        strokeWidth="3"
      />

      {/* the home kitchen, left */}
      <g>
        <path d="M14 168 L74 122 L134 168" fill="#0a5440" />
        <rect x="24" y="166" width="100" height="96" fill="#fff" stroke="#5f6a71" strokeWidth="1.5" />
        <rect
          className="hd-window"
          x="38"
          y="182"
          width="34"
          height="28"
          rx="3"
          fill="#f6f5f2"
          stroke="#5f6a71"
        />
        <path d="M55 182 V210 M38 196 H72" stroke="#5f6a71" />
        <rect x="88" y="210" width="24" height="52" rx="2" fill="#0e6b4f" />
        <g className="hd-steam" fill="none" stroke="#5f6a71" strokeWidth="2" strokeLinecap="round">
          <path d="M46 172 q-5 -8 0 -16 q5 -8 0 -16" />
          <path d="M60 172 q-5 -8 0 -16 q5 -8 0 -16" />
        </g>
        <text x="74" y="112" textAnchor="middle" className="hd-label">
          Home kitchen
        </text>
      </g>

      {/* the customer's home, right */}
      <g>
        <path d="M346 186 L406 146 L466 186" fill="#5f6a71" />
        <rect x="356" y="184" width="100" height="78" fill="#fff" stroke="#5f6a71" strokeWidth="1.5" />
        <rect x="364" y="198" width="26" height="22" rx="3" fill="#f6f5f2" stroke="#5f6a71" />
        {/* the doorway, a person who opens the door, and the door itself on its left hinge */}
        <rect x="408" y="212" width="26" height="50" fill="#18181b" />
        <g className="hd-person">
          <circle cx="421" cy="226" r="6" fill="#b8892c" />
          <path d="M411 262 V246 Q411 236 421 236 Q431 236 431 246 V262 Z" fill="#e8a317" />
        </g>
        <rect className="hd-door" x="408" y="212" width="26" height="50" fill="#0e6b4f" />
        <circle className="hd-knob" cx="428" cy="238" r="1.6" fill="#fff" />
      </g>

      {/* the phone, above the customer's home, with the order on it */}
      <g transform="translate(356 18)">
        <rect width="88" height="128" rx="14" fill="#18181b" />
        <rect x="6" y="8" width="76" height="112" rx="9" fill="#fff" />
        <rect x="12" y="16" width="64" height="40" rx="6" fill="#e7f2ed" />
        <text x="44" y="40" textAnchor="middle" className="hd-phone-title">
          Lunch tiffin
        </text>
        <text x="44" y="72" textAnchor="middle" className="hd-phone-small">
          Mon to Fri
        </text>
        <g className="hd-btn-order">
          <rect x="12" y="84" width="64" height="24" rx="6" fill="#0e6b4f" />
          <text x="44" y="100" textAnchor="middle" className="hd-phone-btn">
            Order
          </text>
        </g>
        <g className="hd-btn-ordered">
          <rect x="12" y="84" width="64" height="24" rx="6" fill="#0a5440" />
          <text x="44" y="100" textAnchor="middle" className="hd-phone-btn">
            Ordered
          </text>
        </g>
        <g className="hd-btn-delivered">
          <rect x="12" y="84" width="64" height="24" rx="6" fill="#1d6b3a" />
          <path d="M17 96 l3 3 l6 -7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <text x="51" y="100" textAnchor="middle" className="hd-phone-btn hd-phone-btn-sm">
            Delivered
          </text>
        </g>
        <circle className="hd-tap" cx="44" cy="96" r="9" fill="#18181b" fillOpacity=".25" />
      </g>

      {/* the order on its way to the kitchen */}
      <circle className="hd-signal" cx="0" cy="0" r="5" fill="#e8a317" />

      {/* Two tiffins, drawn before the car so it hides them: one goes from the kitchen door into the car, the
          other comes out of the car to the customer's door. */}
      <g transform="translate(100 252)">
        <Tiffin className="hd-tiffin-load" />
      </g>
      <g transform="translate(330 252)">
        <Tiffin className="hd-tiffin-drop" />
      </g>

      {/* the kitchen's car */}
      <g className="hd-van">
        <g transform="translate(0 222) scale(0.9)">
          <path d={CAR_BODY} fill="#fff" stroke="#5f6a71" strokeWidth="1" />
          <rect x="4" y="24" width="96" height="3.5" fill="#0e6b4f" />
          <path d="M30 15 L40 6 L54 6 L54 15 Z" fill="#243038" />
          <path d="M57 6 L69 6 Q72 6 74 8 L82 15 L57 15 Z" fill="#243038" />
          <path d="M55.5 4 V33 M60 20 H65" stroke="#5f6a71" strokeWidth=".9" />
          <rect x="96.5" y="20" width="3" height="3" rx="1.2" fill="#ffd08a" />
          <Wheel x={22} />
          <Wheel x={80} />
        </g>
      </g>
    </svg>
  );
}

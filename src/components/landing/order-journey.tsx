/**
 * How an order travels, animated with CSS only (no JavaScript): a small steel tiffin moves from the customer's
 * order to the kitchen, onto the calendar and to the door, and each step lights up as it arrives. The steps are
 * plain text, so the page reads the same without the animation; it stops for people who ask for reduced motion.
 */
const STEPS = [
  {
    title: "You order",
    body: "Compare kitchens, pick a trial meal or a plan, and pay. The order goes straight to the kitchen.",
    icon: "phone",
  },
  {
    title: "The kitchen accepts",
    body: "It confirms your order. If it can't take it, you get a full refund.",
    icon: "pot",
  },
  {
    title: "Your meals are scheduled",
    body: "Each meal gets its day and delivery window. Skip or pause up to 12 hours before.",
    icon: "calendar",
  },
  {
    title: "Tiffin at your door",
    body: "The kitchen brings it on your days, in your window, and marks each meal delivered.",
    icon: "door",
  },
] as const;

export function OrderJourney() {
  return (
    <div className="journey relative mt-8">
      <div aria-hidden="true" className="journey-rail">
        <div className="journey-mover">
          <MiniTiffin />
        </div>
      </div>
      <ol className="journey-steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className="journey-step" data-step={i + 1}>
            <span aria-hidden="true" className="journey-icon">
              <span className="journey-ring" />
              <StepIcon name={s.icon} />
              <span className="journey-check">
                <svg viewBox="0 0 16 16" className="size-3">
                  <path
                    d="M4 8.5l2.5 2.5L12 5.5"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold">{s.title}</span>
              <span className="mt-0.5 block text-muted">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function MiniTiffin() {
  return (
    <svg viewBox="0 0 28 34" className="h-9 w-auto drop-shadow-sm">
      <path d="M8 8 C8 1 20 1 20 8" fill="none" stroke="#5f6a71" strokeWidth="2.2" />
      {[8, 16, 24].map((y, i) => (
        <g key={y}>
          <rect x="4" y={y} width="20" height="7.5" rx="2" fill="#d7dde1" stroke="#5f6a71" />
          <rect
            x="6"
            y={y + 1.2}
            width="16"
            height="1.6"
            rx="0.8"
            fill={["#c4621d", "#b8892c", "#e2bd7f"][i]}
          />
        </g>
      ))}
      <rect x="2" y="7" width="1.8" height="26" rx="0.9" fill="#5f6a71" />
      <rect x="24.2" y="7" width="1.8" height="26" rx="0.9" fill="#5f6a71" />
    </svg>
  );
}

function StepIcon({ name }: { name: (typeof STEPS)[number]["icon"] }) {
  const line = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 24 24" className="relative size-6 text-ink">
      {name === "phone" && (
        <>
          <rect x="7" y="2.5" width="10" height="19" rx="2.2" {...line} />
          <path d="M10 6.5h4M10 10h4M10 13.5h2.5" {...line} />
          <circle cx="12" cy="18.3" r="0.9" fill="currentColor" />
        </>
      )}
      {name === "pot" && (
        <>
          <path d="M4 10h16v5.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 15.5z" {...line} />
          <path d="M2.5 10h19M9 7c0-1.5 1-1.5 1-3M14 7c0-1.5 1-1.5 1-3" {...line} />
        </>
      )}
      {name === "calendar" && (
        <>
          <rect x="3.5" y="5" width="17" height="15" rx="2" {...line} />
          <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" {...line} />
          <path d="M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2" {...line} />
        </>
      )}
      {name === "door" && (
        <>
          <path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17" {...line} />
          <circle cx="14.5" cy="12.5" r="0.9" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

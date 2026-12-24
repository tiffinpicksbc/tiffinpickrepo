"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/cn";

// The founder's receipt printer (2026-12-22, back on 2026-12-24: "this one"). It prints the real order lines on screen;
// `ReceiptSection` puts the real `ReceiptDocument` behind it for "Print or save as PDF".

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export interface ReceiptLine {
  label: string;
  /** Cents; negative for money taken off (shown with a minus). */
  cents: number;
  strong?: boolean;
}

export interface ReceiptPrinterProps {
  /** Top line, e.g. the kitchen's name */
  store: string;
  /** Under the name */
  address?: string;
  taxNumber?: string;
  /** Printed as given */
  date?: string;
  orderNumber: string;
  /** Right of the order number, e.g. "10 meals" */
  detail?: string;
  /** What was bought, before the total */
  items: ReceiptLine[];
  /** The big line, also shown on the printer's screen */
  total: ReceiptLine;
  /** After the total, e.g. refunds, commission, what the kitchen earns */
  after?: ReceiptLine[];
  /** Last line, under the barcode */
  message?: string;
  /** Print once as soon as the printer scrolls into view */
  autoPrint?: boolean;
  onPrint?: (totalCents: number) => void;
  onTear?: () => void;
  className?: string;
}

type Phase = "idle" | "printing" | "printed" | "torn" | "leaving";

const TEAR = 74; // px of pulling before the paper gives
const HOLD = 0.24; // how much it follows until then
const REST = { y: 30, r: -2.2 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const TEETH_DOWN = "conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg)";
const TEETH_UP = "conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg)";

/** The motor: one line, a breath, the next line. Longer breaths where the layout changes. */
const LINES = 21;
const feed = (() => {
  const at = [0];
  const times = [0];
  const weight = Array.from(
    { length: LINES },
    (_, i) => 1 + ((i * 7) % 5) * 0.13 + (i === 4 || i === 11 || i === 16 ? 0.9 : 0),
  );
  const sum = weight.reduce((a, b) => a + b, 0);
  let t = 0;
  weight.forEach((w, i) => {
    at.push((i + 1) / LINES, (i + 1) / LINES);
    times.push((t + Math.min(0.62, w * 0.6)) / sum, i === LINES - 1 ? 1 : (t + w) / sum);
    t += w;
  });
  return { at, times };
})();

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export function ReceiptPrinter({
  store,
  address,
  taxNumber,
  date,
  orderNumber,
  detail,
  items,
  total: totalLine,
  after = [],
  message = "Thank you",
  autoPrint = true,
  onPrint,
  onTear,
  className,
}: ReceiptPrinterProps) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root, { once: true, amount: 0.35 });
  const [phase, setPhase] = useState<Phase>("idle");
  const now = useRef<Phase>("idle");
  const go = (p: Phase) => {
    now.current = p;
    setPhase(p);
  };

  const money = (cents: number) =>
    new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
  const plain = (cents: number) => `${cents < 0 ? "-" : ""}${(Math.abs(cents) / 100).toFixed(2)}`;
  const seed = [...orderNumber].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7); // any order number gives its own bars
  const total = totalLine.cents;

  const amount = useMotionValue(total);
  const amountText = useTransform(amount, (v) => money(v));
  useEffect(() => {
    if (reduce) return amount.set(total);
    const a = animate(amount, total, { duration: 0.35, ease: [0.23, 1, 0.32, 1] });
    return () => a.stop();
  }, [total, amount, reduce]);

  /* ---- Paper ---- */
  const fed = useMotionValue(0); // 0 inside the printer, 1 fully out
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const r = useMotionValue(0);
  const fade = useMotionValue(1);
  const grip = useMotionValue(0); // 1 while the teeth still hold, 0 once the hand has it
  const shrink = useMotionValue(1); // smaller as a torn receipt nears the Print button (founder, 2026-12-24)
  const paper = useTransform(
    [fed, x, y, r, shrink],
    ([f, dx, dy, deg, k]: number[]) =>
      `translate(${dx.toFixed(2)}px, calc(${((f - 1) * 100).toFixed(2)}% + ${dy.toFixed(2)}px)) rotate(${deg.toFixed(2)}deg) scale(${k.toFixed(3)})`,
  );

  const print = useCallback(() => {
    if (now.current !== "idle") return;
    onPrint?.(total);
    if (reduce) {
      fed.set(1);
      return go("printed");
    }
    go("printing");
    animate(fed, feed.at, {
      duration: 2.3,
      times: feed.times,
      ease: "linear",
      onComplete: () => go("printed"),
    });
  }, [fed, onPrint, reduce, total]);

  const started = useRef(false);
  useEffect(() => {
    if (!autoPrint || !seen || started.current) return;
    const id = window.setTimeout(() => {
      started.current = true;
      print();
    }, 350);
    return () => window.clearTimeout(id);
  }, [autoPrint, seen, print]);

  const settle = (vx = 0, vy = 0) => {
    const s = reduce ? { duration: 0 } : { type: "spring" as const, duration: 0.55, bounce: 0.24 };
    animate(y, REST.y, { ...s, velocity: vy });
    animate(x, 0, { ...s, velocity: vx });
    animate(r, REST.r, s);
  };
  const tear = () => {
    go("torn");
    if ("vibrate" in navigator) navigator.vibrate?.([8, 14, 12]);
    onTear?.();
  };
  const next = () => {
    go("leaving");
    const out = {
      duration: reduce ? 0.12 : 0.24,
      ease: [0.4, 0, 0.8, 0.6] as [number, number, number, number],
    };
    if (!reduce) animate(y, REST.y + 90, out);
    animate(fade, 0, {
      ...out,
      onComplete: () => {
        fed.set(0);
        x.set(0);
        y.set(0);
        r.set(0);
        fade.set(1);
        shrink.set(1);
        go("idle");
      },
    });
  };

  /* ---- Drop on "Print" ---- */
  // A receipt dragged onto a `data-print-drop` element (the Print button) opens the print dialog on release
  // (founder, 2026-12-24). The target is marked `data-drop-hover` while the receipt is over it.
  const hovered = useRef<Element | null>(null);
  // Shrinks from full size 240px away from the nearest drop target down to 45% over it.
  const sizeFor = (cx: number, cy: number) => {
    let near = Infinity;
    for (const el of document.querySelectorAll("[data-print-drop]")) {
      const b = el.getBoundingClientRect();
      const dx = Math.max(b.left - cx, 0, cx - b.right);
      const dy = Math.max(b.top - cy, 0, cy - b.bottom);
      near = Math.min(near, Math.hypot(dx, dy));
    }
    return 0.45 + 0.55 * clamp(near / 240, 0, 1);
  };
  const dropTarget = (cx: number, cy: number) =>
    document
      .elementsFromPoint(cx, cy)
      .map((el) => el.closest("[data-print-drop]"))
      .find((el): el is Element => el !== null) ?? null;
  const markHover = (el: Element | null) => {
    if (hovered.current === el) return;
    hovered.current?.removeAttribute("data-drop-hover");
    el?.setAttribute("data-drop-hover", "");
    hovered.current = el;
  };

  /* ---- Pull ---- */
  const drag = useRef<{
    id: number;
    sx: number;
    sy: number;
    bx: number;
    by: number;
    dx: number;
    dy: number;
    free: boolean;
    held: number;
  } | null>(null);
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    if (!d.free) {
      // The cutter holds the top edge: the paper only gives a little, and leans toward the hand
      const pull = d.dy < 0 ? d.dy * 0.06 : d.dy * HOLD;
      y.set(pull);
      x.set(d.dx * 0.03);
      r.set(clamp(-d.dx * 0.014 * clamp(d.dy / TEAR, 0, 1), -2.4, 2.4));
    } else {
      const g = grip.get();
      y.set(d.by + d.dy - g * d.held);
      x.set(d.bx + d.dx * (1 - g * 0.97));
      r.set(clamp(d.dx * 0.035, -9, 9) * (1 - g) + r.get() * g);
    }
  };
  useMotionValueEvent(grip, "change", follow);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (
      (phase !== "printed" && phase !== "torn") ||
      drag.current ||
      (e.pointerType === "mouse" && e.button !== 0)
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    [x, y, r].forEach((m) => m.stop());
    grip.stop();
    grip.set(0);
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      bx: x.get(),
      by: phase === "torn" ? y.get() : 0,
      dx: 0,
      dy: 0,
      free: phase === "torn",
      held: 0,
    };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.sx;
    d.dy = e.clientY - d.sy;
    if (!d.free && d.dy > TEAR) {
      d.held = d.dy * (1 - HOLD);
      d.free = true;
      grip.set(1);
      if (reduce) grip.set(0);
      else animate(grip, 0, { type: "spring", duration: 0.32, bounce: 0.2 });
      tear();
    }
    follow();
    markHover(d.free ? dropTarget(e.clientX, e.clientY) : null);
    if (d.free) shrink.set(sizeFor(e.clientX, e.clientY));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    grip.stop();
    const target = d.free ? dropTarget(e.clientX, e.clientY) : null;
    markHover(null);
    if (reduce) shrink.set(1);
    else animate(shrink, 1, { type: "spring", duration: 0.45, bounce: 0.2 });
    if (target) {
      settle();
      // Let the paper start going back before the dialog stops the page.
      window.setTimeout(() => window.print(), 120);
      return;
    }
    if (d.free) return settle(x.getVelocity(), y.getVelocity());
    const s = { type: "spring" as const, duration: 0.4, bounce: 0.3 };
    animate(y, 0, s);
    animate(x, 0, s);
    animate(r, 0, s);
  };

  const action = {
    idle: "Print receipt",
    printing: "Printing",
    printed: "Tear off",
    torn: "New receipt",
    leaving: "New receipt",
  }[phase];
  const press = () => {
    if (phase === "idle") print();
    else if (phase === "printed") {
      tear();
      settle(0, 260);
    } else if (phase === "torn") next();
  };
  const status = {
    idle: "Ready",
    printing: "Printing",
    printed: "Pull to tear",
    torn: "Thank you",
    leaving: "Ready",
  }[phase];
  const out = phase === "printed" || phase === "torn";
  const cut = phase === "torn" || phase === "leaving";
  const rule = "my-3 border-t border-dashed border-[#2a2926]/35";
  const line = "flex justify-between gap-4";

  return (
    <div ref={root} className={cn("relative w-full max-w-[340px] pb-10 select-none", className)}>
      {/* ------------------------------ Printer ------------------------------ */}
      <motion.div
        className="relative rounded-[30px] bg-[linear-gradient(180deg,#178a66,#0e6b4f_46%,#0a5440)] p-4 pb-9 text-[#eaf5ee] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.38),inset_0_-3px_6px_rgba(0,0,0,0.4),0_30px_44px_-24px_rgba(12,44,32,0.85)] dark:shadow-[inset_0_1.5px_0_rgba(255,255,255,0.3),inset_0_-3px_6px_rgba(0,0,0,0.5),0_30px_50px_-20px_#000]"
        animate={{ y: phase === "printing" && !reduce ? [0, 0.7, 0, 0.5, 0] : 0 }}
        transition={
          phase === "printing" ? { duration: 0.22, repeat: Infinity, ease: "linear" } : { duration: 0.1 }
        }
      >
        <div className="flex h-[74px] items-center justify-between rounded-[18px] bg-[#0c1712] px-4 shadow-[inset_0_2px_7px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.16)]">
          <div>
            <p className="text-[12.5px] text-[#a9cdb8]">{totalLine.label}</p>
            <motion.p className="text-[27px] leading-8 font-semibold tracking-[-0.035em] text-[#d6fbe4] tabular-nums">
              {amountText}
            </motion.p>
          </div>
          <p role="status" className="flex items-center gap-2 text-[13px] text-[#a9cdb8]">
            {status}
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full transition-[background-color,box-shadow] duration-200",
                phase === "printing"
                  ? "animate-pulse bg-[#ffc14d] shadow-[0_0_8px_#ffc14d]"
                  : "bg-[#53e08d] shadow-[0_0_8px_#53e08d]",
              )}
            />
          </p>
        </div>

        <button
          type="button"
          onClick={press}
          aria-disabled={phase === "printing" || phase === "leaving"}
          className={cn(
            "relative mt-3 h-[50px] w-full overflow-hidden rounded-[15px] bg-[linear-gradient(180deg,#fff8e8,#efe2c4)] text-[15.5px] font-semibold tracking-[-0.015em] text-[#1d3a2d] shadow-[inset_0_1px_0_#fff,0_3px_0_#0e271c,0_10px_16px_-6px_rgba(0,0,0,0.5)] transition-[transform,box-shadow] duration-100 outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e6b4f] active:translate-y-[2px] active:shadow-[inset_0_1px_0_#fff,0_1px_0_#0e271c,0_4px_8px_-4px_rgba(0,0,0,0.5)]",
            phase === "printing" && "cursor-default",
          )}
        >
          <AnimatePresence initial={false}>
            <motion.span
              key={action}
              className={cn(
                "absolute inset-0 grid place-items-center",
                phase === "printing" && "text-[#1d3a2d]/65",
              )}
              initial={{ opacity: 0, y: reduce ? 0 : 10, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: reduce ? 0 : -10, filter: "blur(3px)" }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            >
              {action}
            </motion.span>
          </AnimatePresence>
        </button>

        {/* Slot, with the stub that stays behind after tearing */}
        <div
          aria-hidden
          className="absolute inset-x-6 bottom-[13px] h-[11px] rounded-full bg-[#050b08] shadow-[inset_0_2px_4px_#000,0_1px_0_rgba(255,255,255,0.22)]"
        >
          {cut && (
            <span
              className="absolute inset-x-[15px] top-[5px] h-[8px] bg-[#e9e3d4]"
              style={{ mask: `${TEETH_DOWN} 50%/9px 100%`, WebkitMask: `${TEETH_DOWN} 50%/9px 100%` }}
            />
          )}
        </div>
      </motion.div>

      {/* ------------------------------- Paper ------------------------------- */}
      <div className="relative -mt-[19px] px-[39px]" style={{ clipPath: "inset(0 -100vw -100vh -100vw)" }}>
        <motion.div
          role="group"
          aria-label={`Receipt from ${store}`}
          aria-hidden={!out}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ transform: paper, opacity: fade, transformOrigin: "50% 0%" }}
          className={cn(
            "will-change-transform",
            out && "cursor-grab active:cursor-grabbing",
            phase === "printed" ? "touch-none" : "touch-pan-y",
          )}
        >
          <div className="[filter:drop-shadow(0_1px_1px_rgba(40,30,10,0.2))_drop-shadow(0_16px_16px_rgba(40,30,10,0.2))]">
            {/* Until it is torn there is more paper on the roll */}
            {!cut && <span aria-hidden className="absolute inset-x-0 -top-12 h-[49px] bg-[#f3eee2]" />}
            <div
              className="relative bg-[linear-gradient(180deg,#f3eee2,#fffdf8_40%,#f7f3e8)] px-5 pt-7 pb-8 font-mono text-[12px] leading-[19px] text-[#2a2926]"
              style={
                cut
                  ? {
                      mask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                      WebkitMask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                    }
                  : { mask: `${TEETH_DOWN} 50%/9px 100%`, WebkitMask: `${TEETH_DOWN} 50%/9px 100%` }
              }
            >
              <p className="text-center font-sans text-[19px] leading-6 font-bold tracking-[-0.03em]">
                {store}
              </p>
              {address && <p className="mt-0.5 text-center">{address}</p>}
              {taxNumber && <p className="mt-0.5 text-center">GST no. {taxNumber}</p>}
              <div className={rule} />
              <p className={line}>
                <span>Order {orderNumber}</span>
                {detail && <span>{detail}</span>}
              </p>
              {date && <p>{date}</p>}
              <div className={rule} />
              {items.map((i) => (
                <Line key={i.label} line={i} plain={plain} />
              ))}
              <div className={rule} />
              <p className={cn(line, "mt-1.5 text-[17px] leading-6 font-bold")}>
                <span>{totalLine.label}</span>
                <span className="tracking-[-0.03em] tabular-nums">{money(total)}</span>
              </p>
              {after.length > 0 && <div className={rule} />}
              {after.map((i) => (
                <Line key={i.label} line={i} plain={plain} />
              ))}
              <svg
                viewBox="0 0 220 34"
                preserveAspectRatio="none"
                className="mt-4 h-[34px] w-full"
                aria-hidden
              >
                {Array.from({ length: 55 }, (_, i) => (
                  <rect
                    key={i}
                    x={i * 4}
                    width={[1.3, 2.6, 1.3, 3.2, 0, 2][(i * 13 + seed + ((i * i) % 7)) % 6]}
                    height={34}
                    fill="#2a2926"
                  />
                ))}
              </svg>
              <p className="mt-2 text-center">{message}</p>
            </div>
          </div>
        </motion.div>
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-[39px] top-0 h-[18px] bg-[linear-gradient(180deg,rgba(40,32,16,0.42),rgba(40,32,16,0))] transition-opacity duration-150",
            (phase === "idle" || cut) && "opacity-0",
          )}
        />
      </div>
    </div>
  );
}

function Line({ line, plain }: { line: ReceiptLine; plain: (cents: number) => string }) {
  return (
    <p className={cn("flex justify-between gap-4", line.strong && "font-bold")}>
      <span className="truncate">{line.label}</span>
      <span className="tabular-nums">{plain(line.cents)}</span>
    </p>
  );
}

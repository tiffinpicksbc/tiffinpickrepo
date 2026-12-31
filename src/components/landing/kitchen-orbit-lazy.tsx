"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Dish } from "./kitchen-orbit";

const KitchenOrbit = lazy(() => import("./kitchen-orbit"));

/**
 * The kitchen carousel on the home page, on phones and computers (founder, 2026-12-31: "show the dish animation ... on
 * mobile version"). It (and GSAP) loads only once the visitor scrolls near it, so the first screen stays fast and
 * someone who never scrolls that far never downloads it.
 */
export function KitchenOrbitLazy({ kitchens, backdrop }: { kitchens: Dish[]; backdrop?: string }) {
  const spot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = spot.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          seen.disconnect();
        }
      },
      { rootMargin: "20% 0px" },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={spot} className="min-h-svh">
      {near && (
        <Suspense fallback={<div className="h-svh" />}>
          <KitchenOrbit dishes={kitchens} height="100svh" backdrop={backdrop} />
        </Suspense>
      )}
    </div>
  );
}

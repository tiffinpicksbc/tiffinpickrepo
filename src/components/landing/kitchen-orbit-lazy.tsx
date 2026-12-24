"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import type { Dish } from "./kitchen-orbit";

const KitchenOrbit = lazy(() => import("./kitchen-orbit"));

/**
 * The kitchen carousel of the new desktop home page. It (and GSAP) loads only on screens 1024 px and wider, after the
 * page has loaded, so phones never download it and it doesn't slow the first paint.
 */
export function KitchenOrbitLazy({ kitchens, backdrop }: { kitchens: Dish[]; backdrop?: string }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 64rem)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  if (!wide) return null;
  return (
    <Suspense fallback={<div className="h-svh" />}>
      <KitchenOrbit dishes={kitchens} height="100svh" backdrop={backdrop} />
    </Suspense>
  );
}

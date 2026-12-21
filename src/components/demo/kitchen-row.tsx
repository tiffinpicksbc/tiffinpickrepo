import Link from "next/link";
import type { DemoKitchen } from "@/lib/demo/kitchens";
import { KitchenCard } from "./kitchen-card";

/** A titled row of kitchen cards that scrolls sideways, like a food app's home screen. */
export function KitchenRow({
  title,
  kitchens,
  moreHref,
  note,
}: {
  title: string;
  kitchens: readonly DemoKitchen[];
  moreHref: string;
  note?: string;
}) {
  const id = `row-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id={id} className="text-xl font-bold">
            {title}
          </h2>
          {note && <p className="text-sm text-muted">{note}</p>}
        </div>
        <Link href={moreHref} className="text-sm font-semibold text-brand hover:underline">
          See all<span className="sr-only">: {title}</span>
        </Link>
      </div>
      <ul className="scroll-row -mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2">
        {kitchens.map((k) => (
          <li key={k.slug} className="flex w-[78%] shrink-0 snap-start sm:w-[42%] lg:w-[31%]">
            <KitchenCard kitchen={k} />
          </li>
        ))}
      </ul>
    </section>
  );
}

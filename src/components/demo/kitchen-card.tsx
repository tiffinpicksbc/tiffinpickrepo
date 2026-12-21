import Link from "next/link";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import { formatCad, perMealCents, type DemoKitchen } from "@/lib/demo/kitchens";
import { DietTags, SampleBadge } from "./demo-chrome";

export function KitchenCard({ kitchen }: { kitchen: DemoKitchen }) {
  const cheapest = Math.min(...kitchen.plans.map(perMealCents));
  return (
    <article className="flex w-full flex-col rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-bold">
          <Link href={`/demo/kitchens/${kitchen.slug}`} className="hover:underline">
            {kitchen.name}
          </Link>
        </h3>
        <SampleBadge />
      </div>
      <p className="mt-1 text-sm text-muted">
        {kitchen.cuisine} · {shortCityLabel(kitchen.city)} · {kitchen.days}
      </p>
      <div className="mt-3">
        <DietTags diets={kitchen.diets.map((d) => labelFor(DIETS, d))} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">Trial meal</dt>
          <dd className="text-lg font-bold">{formatCad(kitchen.trialPriceCents)}</dd>
        </div>
        <div>
          <dt className="text-muted">On a plan, from</dt>
          <dd className="text-lg font-bold">
            {formatCad(cheapest)}
            <span className="text-sm font-normal text-muted"> /meal</span>
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-sm">
        <span className="text-muted">Delivers to:</span> {kitchen.deliversTo.map(shortCityLabel).join(", ")}
      </p>
      <Link
        href={`/demo/kitchens/${kitchen.slug}`}
        className="mt-4 self-start font-semibold text-saffron underline"
        aria-label={`See menu and plans for ${kitchen.name}`}
      >
        See menu and plans
      </Link>
    </article>
  );
}

import Link from "next/link";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import { formatCad, lowestPerMealCents, type DemoKitchen } from "@/lib/demo/kitchens";
import { CompareToggle } from "./compare";
import { DietTags, SampleBadge } from "./demo-chrome";
import { samplePhotos } from "@/lib/demo/photos";

export function KitchenCard({ kitchen, className }: { kitchen: DemoKitchen; className?: string }) {
  const href = `/demo/kitchens/${kitchen.slug}`;
  return (
    <article className={cn("group relative flex w-full flex-col", className)}>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-cream">
        {/* eslint-disable-next-line @next/next/no-img-element -- local sample pictures */}
        <img
          src={samplePhotos(kitchen)[0].src}
          alt=""
          loading="lazy"
          width={640}
          height={640}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <SampleBadge className="absolute top-3 left-3" />
        <CompareToggle slug={kitchen.slug} name={kitchen.name} className="absolute top-2.5 right-2.5 z-10" />
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h3 className="leading-snug font-semibold">
          {/* The whole card is clickable; the compare button sits above the link. */}
          <Link
            href={href}
            aria-label={`See menu and plans for ${kitchen.name}`}
            className="after:absolute after:inset-0 after:rounded-2xl hover:underline"
          >
            {kitchen.name}
          </Link>
        </h3>
        <p className="shrink-0 text-right text-sm">
          <span className="font-semibold">{formatCad(lowestPerMealCents(kitchen))}</span>
          <span className="text-muted">/meal</span>
        </p>
      </div>
      <p className="mt-0.5 text-sm text-muted">
        {kitchen.cuisine} from {shortCityLabel(kitchen.city)}
      </p>
      <p className="mt-0.5 text-sm text-muted">
        Trial meal {formatCad(kitchen.trialPriceCents)}, delivers {kitchen.days}
      </p>
      <div className="mt-2">
        <DietTags diets={kitchen.diets.map((d) => labelFor(DIETS, d))} />
      </div>
    </article>
  );
}

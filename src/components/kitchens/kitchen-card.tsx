import Link from "next/link";
import { mealStyleLabel } from "@/lib/constants/meal-styles";
import { CompareToggle } from "@/components/demo/compare";
import { DietTags } from "@/components/demo/demo-chrome";
import { ThaliArt } from "@/components/demo/thali-art";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { labelFor, PICKABLE_DIETS } from "@/lib/constants/options";
import { kitchenHref, weekdaysLabel, type LiveKitchen } from "@/lib/marketplace/listing";
import { formatCents } from "@/lib/validation/menu";

/**
 * Shown only on kitchens that are listed, which requires an admin to have checked the kitchen's permit.
 * Wording is fixed by the rules: "permit checked", never "inspected".
 */
export function PermitBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-surface/95 px-2 py-0.5 text-xs font-semibold text-brand shadow-sm",
        className,
      )}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      Permit checked
    </span>
  );
}

export const dietLabels = (diets: readonly string[]) =>
  PICKABLE_DIETS.filter((d) => diets.includes(d.value)).map((d) => labelFor(PICKABLE_DIETS, d.value));

export function LiveKitchenCard({
  kitchen,
  opensSoon = false,
  rating,
  className,
}: {
  kitchen: LiveKitchen;
  /** Average of taste, portion and on time, and how many reviews (none yet: not shown). */
  rating?: { overall: number; reviews: number };
  /** Ordering is not open yet in any city this kitchen delivers to. */
  opensSoon?: boolean;
  className?: string;
}) {
  return (
    <article className={cn("group relative flex w-full flex-col", className)}>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-cream">
        <ThaliArt
          id={`card-${kitchen.slug}`}
          menu={kitchen.dish_names}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <PermitBadge className="absolute top-3 left-3" />
        <CompareToggle
          scope="live"
          slug={kitchen.slug}
          name={kitchen.business_name}
          className="absolute top-2.5 right-2.5 z-10"
        />
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h3 className="leading-snug font-semibold">
          {/* The whole card is clickable; the compare button sits above the link. */}
          <Link
            href={kitchenHref(kitchen.slug)}
            aria-label={`See menu and plans for ${kitchen.business_name}`}
            className="after:absolute after:inset-0 after:rounded-2xl hover:underline"
          >
            {kitchen.business_name}
          </Link>
        </h3>
        <p className="shrink-0 text-right text-sm">
          <span className="font-semibold">{formatCents(kitchen.lowest_per_meal_cents)}</span>
          <span className="text-muted">/meal</span>
        </p>
      </div>
      <p className="mt-0.5 text-sm text-muted">
        {rating && (
          <>
            <span className="font-semibold text-ink">{rating.overall.toFixed(1)}</span>/5 ({rating.reviews}{" "}
            {rating.reviews === 1 ? "review" : "reviews"}),{" "}
          </>
        )}
        from {shortCityLabel(kitchen.base_city)}, delivers {weekdaysLabel(kitchen.weekdays)}
      </p>
      <p className="mt-0.5 text-sm text-muted">
        {kitchen.trial_price_cents !== null
          ? `Trial meal ${formatCents(kitchen.trial_price_cents)}`
          : "No trial"}
        {kitchen.delivery_fee_cents === 0
          ? ", free delivery"
          : `, ${formatCents(kitchen.delivery_fee_cents)} delivery`}
      </p>
      {kitchen.styles.length > 0 && (
        <p className="mt-0.5 text-sm font-semibold text-brand">
          {kitchen.styles.map(mealStyleLabel).join(", ")}
        </p>
      )}
      {opensSoon && <p className="mt-0.5 text-sm font-semibold">Ordering opens soon</p>}
      <div className="mt-2">
        <DietTags diets={dietLabels(kitchen.diets)} />
      </div>
    </article>
  );
}

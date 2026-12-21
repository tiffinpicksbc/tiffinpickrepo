import { cn } from "@/lib/cn";
import { allergenLabel } from "@/lib/constants/allergens";
import type { DemoKitchen } from "@/lib/demo/kitchens";

/** What a kitchen's food contains and may contain, as two short lines. */
export function AllergenList({ kitchen, className }: { kitchen: DemoKitchen; className?: string }) {
  const { contains, mayContain } = kitchen.allergens;
  return (
    <dl className={cn("space-y-1", className)}>
      <div>
        <dt className="inline font-semibold">Contains: </dt>
        <dd className="inline">{contains.length ? contains.map(allergenLabel).join(", ") : "none listed"}</dd>
      </div>
      {mayContain.length > 0 && (
        <div>
          <dt className="inline font-semibold">May contain: </dt>
          <dd className="inline">{mayContain.map(allergenLabel).join(", ")}</dd>
        </div>
      )}
    </dl>
  );
}

/** Shown next to allergen information. TODO(legal): have a BC lawyer review this wording before launch. */
export function AllergenNotice({ className }: { className?: string }) {
  return (
    <p className={cn("text-sm text-muted", className)}>
      Made in a home kitchen that also handles other allergens, so traces are possible. If you have a severe
      allergy, ask the kitchen before you order.
    </p>
  );
}

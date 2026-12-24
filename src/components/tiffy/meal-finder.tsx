import { SubmitButton } from "@/components/tiffy/submit-button";
import { TIFFY } from "@/lib/tiffy/answer";
import { MAX_FINDER_CHARS } from "@/lib/tiffy/finder";
import { findMeals } from "@/server/actions/tiffy-finder";

/**
 * "Or just tell Tiffy" under the home page's "What do you feel like?" chips: free words become our browse filters
 * (`findMeals`). A plain form, so it works without JavaScript.
 */
export function MealFinder() {
  return (
    <form action={findMeals} className="mt-5 max-w-2xl" role="search" aria-label={`Ask ${TIFFY}`}>
      <label htmlFor="meal-finder" className="font-semibold">
        Or tell {TIFFY} what you want
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="meal-finder"
          name="q"
          type="text"
          required
          maxLength={MAX_FINDER_CHARS}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Veg near SFU, no nuts, under $15"
          aria-describedby="meal-finder-hint"
          className="min-h-12 flex-1 rounded-full border border-line bg-surface px-5"
        />
        <SubmitButton pendingLabel={`${TIFFY} is looking…`}>Ask {TIFFY}</SubmitButton>
      </div>
      <p id="meal-finder-hint" className="mt-2 text-sm text-muted">
        {TIFFY} turns your words into filters and shows our kitchens that match. Please don&rsquo;t write your
        name or phone number.
      </p>
    </form>
  );
}

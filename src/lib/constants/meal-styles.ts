/**
 * Meal styles (founder, 2026-12-24: "not just Indian ... balanced meals, protein-based meals, traditional Indian
 * lunches"). Each kitchen picks them for each of its plans and answers for them, like allergens. "High protein" is the
 * kitchen's own description, never a nutrition claim checked by us; protein grams are shown as the kitchen's estimate.
 */
export const MEAL_STYLES = [
  { value: "indian", label: "Traditional Indian", hint: "Dal, sabzi, roti, rice and the like." },
  { value: "balanced", label: "Balanced", hint: "A set mix of grains, protein and vegetables in each meal." },
  {
    value: "high_protein",
    label: "High protein",
    hint: "Protein (meat, paneer, tofu, eggs, lentils) is the main part.",
  },
] as const;

export type MealStyle = (typeof MEAL_STYLES)[number]["value"];

export const isMealStyle = (v: string): v is MealStyle => MEAL_STYLES.some((s) => s.value === v);

export const mealStyleLabel = (v: string) => MEAL_STYLES.find((s) => s.value === v)?.label ?? v;

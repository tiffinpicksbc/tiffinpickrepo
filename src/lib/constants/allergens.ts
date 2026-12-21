// Health Canada's priority food allergens (plus gluten sources, covered here by wheat), in plain words.
// Used by the demo now; at launch kitchens will list these for every dish.

export const ALLERGENS = [
  { value: "peanuts", label: "Peanuts" },
  { value: "tree_nuts", label: "Tree nuts" },
  { value: "milk", label: "Milk" },
  { value: "egg", label: "Egg" },
  { value: "wheat", label: "Wheat (gluten)" },
  { value: "soy", label: "Soy" },
  { value: "sesame", label: "Sesame" },
  { value: "mustard", label: "Mustard" },
  { value: "fish", label: "Fish" },
  { value: "shellfish", label: "Shellfish" },
  { value: "sulphites", label: "Sulphites" },
] as const;

export type Allergen = (typeof ALLERGENS)[number]["value"];

export const allergenLabel = (value: string) => ALLERGENS.find((a) => a.value === value)?.label ?? value;

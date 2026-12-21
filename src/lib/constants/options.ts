// Option lists shared by the forms, server validation and the admin dashboard.
// Database check constraints mirror DIETS and PERMIT_STATUSES — change both together.

export const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "non_veg", label: "Non-vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "halal", label: "Halal" },
  { value: "no_preference", label: "No preference" },
] as const;

export const PERMIT_STATUSES = [
  { value: "yes", label: "Yes, I hold a food permit" },
  { value: "in_progress", label: "Application in progress" },
  { value: "no", label: "Not yet" },
] as const;

type Values<T extends readonly { value: string }[]> = T[number]["value"];
export type Diet = Values<typeof DIETS>;
export type PickableDiet = Exclude<Diet, "no_preference">;

/** Diets a customer or kitchen can pick; picking none means no preference. */
export const PICKABLE_DIETS = DIETS.filter(
  (d): d is Extract<(typeof DIETS)[number], { value: PickableDiet }> => d.value !== "no_preference",
);

export const valuesOf = <T extends readonly { value: string }[]>(list: T) =>
  list.map((o) => o.value) as unknown as [Values<T>, ...Values<T>[]];

export const labelFor = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((o) => o.value === value)?.label ?? value;

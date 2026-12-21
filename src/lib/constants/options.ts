// Option lists shared by the forms, server validation and the admin dashboard.
// Database check constraints mirror DIETS, CUISINES, BUDGETS, PERMIT_* — change both together.

export const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "non_veg", label: "Non-vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "halal", label: "Halal" },
  { value: "no_preference", label: "No preference" },
] as const;

export const CUISINES = [
  { value: "punjabi", label: "Punjabi" },
  { value: "gujarati", label: "Gujarati" },
  { value: "south_indian", label: "South Indian" },
  { value: "north_indian", label: "North Indian" },
  { value: "jain", label: "Jain" },
  { value: "other", label: "Other" },
] as const;

export const BUDGETS = [
  { value: "under_200", label: "Under $200 / month" },
  { value: "200_300", label: "$200–$300 / month" },
  { value: "300_400", label: "$300–$400 / month" },
  { value: "400_500", label: "$400–$500 / month" },
  { value: "500_plus", label: "$500+ / month" },
] as const;

export const PERMIT_STATUSES = [
  { value: "yes", label: "Yes, I hold a food permit" },
  { value: "in_progress", label: "Application in progress" },
  { value: "no", label: "Not yet" },
] as const;

export const PERMIT_AUTHORITIES = [
  { value: "fraser_health", label: "Fraser Health" },
  { value: "vancouver_coastal_health", label: "Vancouver Coastal Health" },
  { value: "other", label: "Other authority" },
  { value: "not_sure", label: "Not sure" },
] as const;

type Values<T extends readonly { value: string }[]> = T[number]["value"];
export type Diet = Values<typeof DIETS>;
export type Cuisine = Values<typeof CUISINES>;
export type Budget = Values<typeof BUDGETS>;

export const valuesOf = <T extends readonly { value: string }[]>(list: T) =>
  list.map((o) => o.value) as unknown as [Values<T>, ...Values<T>[]];

export const labelFor = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((o) => o.value === value)?.label ?? value;

// MADE-UP KITCHENS FOR THE /demo PAGES ONLY.
// They show how browsing and the kitchen dashboard will work. They are not real businesses, have not
// applied, and none has had a permit checked, so the demo never labels them "permit checked".
// Prices are illustrative, in integer cents (CAD).

import type { Allergen } from "@/lib/constants/allergens";
import type { City } from "@/lib/constants/cities";
import type { Diet } from "@/lib/constants/options";

export type DemoPlan = { name: string; meals: number; priceCents: number };

export type DemoKitchen = {
  slug: string;
  name: string;
  city: City;
  /** Cities the kitchen delivers to, its own city first. */
  deliversTo: readonly City[];
  cuisine: string;
  diets: readonly Exclude<Diet, "no_preference">[];
  about: string;
  days: string;
  orderBy: string;
  trialPriceCents: number;
  plans: readonly DemoPlan[];
  /** A typical day's tiffin. */
  sampleMenu: readonly string[];
  /** What the food contains, and what it may contain because the kitchen also handles it. */
  allergens: { contains: readonly Allergen[]; mayContain: readonly Allergen[] };
};

const weekly = (priceCents: number): DemoPlan => ({ name: "5 meals a week", meals: 5, priceCents });
const monthly = (priceCents: number): DemoPlan => ({ name: "20 meals a month", meals: 20, priceCents });

export const DEMO_KITCHENS: readonly DemoKitchen[] = [
  {
    slug: "newton-family-rasoi",
    name: "Newton Family Rasoi",
    city: "surrey",
    deliversTo: ["surrey", "delta", "langley_city", "white_rock"],
    cuisine: "Punjabi",
    diets: ["veg", "non_veg"],
    about: "A mother-and-son kitchen cooking Punjabi home food, with rotis made fresh every morning.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1299,
    plans: [weekly(5999), monthly(21999)],
    sampleMenu: ["Dal makhani", "Aloo gobi", "4 rotis", "Jeera rice", "Raita", "Salad"],
    allergens: { contains: ["milk", "wheat"], mayContain: ["tree_nuts"] },
  },
  {
    slug: "fleetwood-veg-tiffin",
    name: "Fleetwood Veg Tiffin",
    city: "surrey",
    deliversTo: ["surrey", "langley_township"],
    cuisine: "Gujarati",
    diets: ["veg", "jain"],
    about: "Pure vegetarian Gujarati thali, with Jain options cooked without onion and garlic.",
    days: "Mon–Fri",
    orderBy: "9 pm the day before",
    trialPriceCents: 1199,
    plans: [weekly(5499), monthly(19999)],
    sampleMenu: ["Gujarati dal", "Sev tameta", "3 rotlis", "Rice", "Kadhi", "Chaas"],
    allergens: { contains: ["milk", "wheat", "peanuts"], mayContain: ["sesame"] },
  },
  {
    slug: "point-grey-thali",
    name: "Point Grey Thali",
    city: "vancouver",
    deliversTo: ["vancouver", "ubc_uel"],
    cuisine: "North Indian",
    diets: ["veg", "non_veg", "halal"],
    about: "Home-style North Indian lunches delivered close to UBC and Kitsilano.",
    days: "Mon–Fri",
    orderBy: "8 pm the day before",
    trialPriceCents: 1449,
    plans: [weekly(6799), monthly(25499)],
    sampleMenu: ["Chicken curry or paneer butter masala", "Yellow dal", "3 rotis", "Basmati rice", "Salad"],
    allergens: { contains: ["milk", "wheat", "tree_nuts"], mayContain: [] },
  },
  {
    slug: "fraser-street-dabba",
    name: "Fraser Street Dabba",
    city: "vancouver",
    deliversTo: ["vancouver", "burnaby", "new_westminster"],
    cuisine: "Punjabi",
    diets: ["veg", "non_veg"],
    about: "Generous Punjabi portions from South Vancouver, popular with Langara students.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1349,
    plans: [weekly(6299), monthly(22999)],
    sampleMenu: ["Rajma", "Mix veg", "4 rotis", "Rice", "Pickle", "Salad"],
    allergens: { contains: ["wheat", "mustard"], mayContain: ["milk"] },
  },
  {
    slug: "metrotown-south-kitchen",
    name: "Metrotown South Kitchen",
    city: "burnaby",
    deliversTo: ["burnaby", "vancouver", "new_westminster"],
    cuisine: "South Indian",
    diets: ["veg"],
    about: "South Indian meals with sambar, rasam and a rotating poriyal, close to SFU and BCIT.",
    days: "Mon–Fri",
    orderBy: "7 pm the day before",
    trialPriceCents: 1299,
    plans: [weekly(5999), monthly(21499)],
    sampleMenu: ["Sambar", "Rasam", "Beans poriyal", "Rice", "Curd rice", "Papad"],
    allergens: { contains: ["milk", "mustard"], mayContain: [] },
  },
  {
    slug: "no-3-road-dosa-tiffin",
    name: "No. 3 Road Dosa Tiffin",
    city: "richmond",
    deliversTo: ["richmond", "vancouver", "delta"],
    cuisine: "South Indian",
    diets: ["veg", "jain"],
    about: "Dosa and idli tiffins with fresh chutneys, plus a Jain menu on request.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1249,
    plans: [weekly(5799), monthly(20999)],
    sampleMenu: ["2 masala dosas", "Sambar", "Coconut chutney", "Tomato chutney", "Lemon rice"],
    allergens: { contains: ["mustard"], mayContain: ["peanuts", "milk"] },
  },
  {
    slug: "tri-cities-thali-ghar",
    name: "Tri-Cities Thali Ghar",
    city: "coquitlam",
    deliversTo: ["coquitlam", "port_coquitlam", "port_moody", "anmore", "belcarra"],
    cuisine: "Gujarati",
    diets: ["veg", "jain"],
    about: "Gujarati and Jain thalis for the Tri-Cities, near Douglas College.",
    days: "Mon–Fri",
    orderBy: "9 pm the day before",
    trialPriceCents: 1199,
    plans: [weekly(5599), monthly(20499)],
    sampleMenu: ["Toor dal", "Bhindi", "3 rotlis", "Rice", "Khichdi", "Chaas"],
    allergens: { contains: ["milk", "wheat", "peanuts"], mayContain: ["sesame"] },
  },
  {
    slug: "new-west-halal-tiffin",
    name: "New West Halal Tiffin",
    city: "new_westminster",
    deliversTo: ["new_westminster", "burnaby", "coquitlam", "surrey"],
    cuisine: "Hyderabadi",
    diets: ["non_veg", "halal"],
    about: "Halal Hyderabadi meals, with biryani every Friday.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1499,
    plans: [weekly(6999), monthly(25999)],
    sampleMenu: ["Chicken korma", "Dal", "Bagara rice", "2 rotis", "Mirchi ka salan"],
    allergens: { contains: ["milk", "wheat", "tree_nuts", "peanuts", "sesame"], mayContain: [] },
  },
  {
    slug: "lonsdale-tiffin-co",
    name: "Lonsdale Tiffin Co.",
    city: "north_vancouver_city",
    deliversTo: ["north_vancouver_city", "north_vancouver_district", "west_vancouver"],
    cuisine: "North Indian",
    diets: ["veg", "non_veg"],
    about: "North Shore tiffins with lighter, less-oil options, close to Capilano University.",
    days: "Mon–Fri",
    orderBy: "8 pm the day before",
    trialPriceCents: 1449,
    plans: [weekly(6799), monthly(24999)],
    sampleMenu: ["Chana masala", "Palak paneer", "3 rotis", "Brown rice", "Salad"],
    allergens: { contains: ["milk", "wheat"], mayContain: ["tree_nuts"] },
  },
  {
    slug: "ladner-lunchbox",
    name: "Ladner Lunchbox",
    city: "delta",
    deliversTo: ["delta", "tsawwassen_first_nation", "richmond", "surrey"],
    cuisine: "Punjabi",
    diets: ["veg", "non_veg"],
    about: "Punjabi lunches from Delta, delivered to homes and workplaces.",
    days: "Mon–Fri",
    orderBy: "8 pm the day before",
    trialPriceCents: 1299,
    plans: [weekly(5999), monthly(21999)],
    sampleMenu: ["Kadhi pakora", "Aloo methi", "4 rotis", "Rice", "Salad"],
    allergens: { contains: ["milk", "wheat"], mayContain: [] },
  },
  {
    slug: "willoughby-rasoi",
    name: "Willoughby Rasoi",
    city: "langley_township",
    deliversTo: ["langley_township", "langley_city", "surrey"],
    cuisine: "Punjabi",
    diets: ["veg", "non_veg"],
    about: "Family-style Punjabi meals for Langley, near Kwantlen and Trinity Western.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1299,
    plans: [weekly(5999), monthly(21999)],
    sampleMenu: ["Butter chicken or shahi paneer", "Dal tadka", "4 rotis", "Rice", "Salad"],
    allergens: { contains: ["milk", "wheat", "tree_nuts"], mayContain: [] },
  },
  {
    slug: "maple-ridge-masala-kitchen",
    name: "Maple Ridge Masala Kitchen",
    city: "maple_ridge",
    deliversTo: ["maple_ridge", "pitt_meadows"],
    cuisine: "North Indian",
    diets: ["veg", "non_veg"],
    about: "Weekday tiffins for Maple Ridge and Pitt Meadows.",
    days: "Mon–Fri",
    orderBy: "7 pm the day before",
    trialPriceCents: 1299,
    plans: [weekly(5999), monthly(21999)],
    sampleMenu: ["Egg curry or matar paneer", "Dal", "3 rotis", "Rice", "Salad"],
    allergens: { contains: ["milk", "wheat", "egg"], mayContain: [] },
  },
  {
    slug: "white-rock-home-meals",
    name: "White Rock Home Meals",
    city: "white_rock",
    deliversTo: ["white_rock", "surrey"],
    cuisine: "Bengali",
    diets: ["veg", "non_veg"],
    about: "Bengali home cooking with fish curry twice a week.",
    days: "Mon–Fri",
    orderBy: "8 pm the day before",
    trialPriceCents: 1399,
    plans: [weekly(6499), monthly(23999)],
    sampleMenu: ["Fish curry or chhanar dalna", "Masoor dal", "Aloo posto", "Rice"],
    allergens: { contains: ["fish", "mustard", "milk"], mayContain: ["shellfish"] },
  },
  {
    slug: "abbotsford-desi-kitchen",
    name: "Abbotsford Desi Kitchen",
    city: "abbotsford",
    deliversTo: ["abbotsford", "mission"],
    cuisine: "Punjabi",
    diets: ["veg", "non_veg"],
    about: "Punjabi tiffins for Abbotsford and Mission, close to UFV.",
    days: "Mon–Sat",
    orderBy: "8 pm the day before",
    trialPriceCents: 1199,
    plans: [weekly(5499), monthly(19999)],
    sampleMenu: ["Sarson da saag or chicken curry", "Dal", "4 rotis", "Rice", "Salad"],
    allergens: { contains: ["milk", "wheat", "mustard"], mayContain: [] },
  },
  {
    slug: "chilliwack-home-tiffin",
    name: "Chilliwack Home Tiffin",
    city: "chilliwack",
    deliversTo: ["chilliwack", "kent", "harrison_hot_springs"],
    cuisine: "North Indian",
    diets: ["veg"],
    about: "Vegetarian home meals for Chilliwack and Agassiz.",
    days: "Mon–Fri",
    orderBy: "7 pm the day before",
    trialPriceCents: 1149,
    plans: [weekly(5299), monthly(19499)],
    sampleMenu: ["Chole", "Jeera aloo", "3 rotis", "Rice", "Raita"],
    allergens: { contains: ["milk", "wheat"], mayContain: [] },
  },
  {
    // Not every kitchen cooks Indian food (founder, 2026-12-24): a meal-prep kitchen with high-protein plans.
    slug: "brentwood-fuel-kitchen",
    name: "Brentwood Fuel Kitchen",
    city: "burnaby",
    deliversTo: ["burnaby", "vancouver", "new_westminster"],
    cuisine: "Meal prep",
    diets: ["veg", "non_veg"],
    about:
      "High-protein meal prep for students who train: chicken, salmon and paneer bowls with the macros on the lid.",
    days: "Mon–Fri",
    orderBy: "6 pm the day before",
    trialPriceCents: 1499,
    plans: [weekly(6999), monthly(25999)],
    sampleMenu: ["Chicken pasta", "Steamed broccoli", "Salmon rice bowl", "Black bean salad"],
    allergens: { contains: ["wheat", "fish", "milk"], mayContain: ["sesame", "soy"] },
  },
];

/** The kitchen shown in the kitchen-owner dashboard demo. */
export const DASHBOARD_KITCHEN = DEMO_KITCHENS[0];

export const findDemoKitchen = (slug: string) => DEMO_KITCHENS.find((k) => k.slug === slug);

/** True when a kitchen's food contains, or may contain, an allergen. */
export const listsAllergen = (kitchen: DemoKitchen, allergen: string) =>
  [...kitchen.allergens.contains, ...kitchen.allergens.mayContain].includes(allergen as Allergen);

/**
 * Kitchens that deliver to a city (all when no city) and cook every diet asked for (a household that wants
 * veg and non-veg needs a kitchen that makes both), leaving out any kitchen that contains or may contain an
 * allergen to avoid, cheapest trial first.
 */
export function demoKitchensFor(
  city?: string,
  diets: readonly string[] = [],
  avoid: readonly string[] = [],
): DemoKitchen[] {
  return DEMO_KITCHENS.filter((k) => !city || (k.deliversTo as readonly string[]).includes(city))
    .filter((k) => diets.every((d) => d === "no_preference" || (k.diets as readonly string[]).includes(d)))
    .filter((k) => !avoid.some((a) => listsAllergen(k, a)))
    .sort((a, b) => a.trialPriceCents - b.trialPriceCents);
}

const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
export const formatCad = (cents: number) => cad.format(cents / 100);

/** Price per meal for a plan, rounded to the cent. */
export const perMealCents = (plan: DemoPlan) => Math.round(plan.priceCents / plan.meals);

/** The lowest price per meal across a kitchen's plans. */
export const lowestPerMealCents = (kitchen: DemoKitchen) => Math.min(...kitchen.plans.map(perMealCents));

/** Sort orders for the demo browse page. */
export const DEMO_SORTS = [
  { value: "trial", label: "Trial price" },
  { value: "per_meal", label: "Price per meal" },
  { value: "name", label: "Name" },
] as const;

export function sortDemoKitchens(kitchens: DemoKitchen[], sort: string): DemoKitchen[] {
  if (sort === "per_meal") return [...kitchens].sort((a, b) => lowestPerMealCents(a) - lowestPerMealCents(b));
  if (sort === "name") return [...kitchens].sort((a, b) => a.name.localeCompare(b.name));
  return kitchens;
}

/** Up to three known kitchens from a compare link (`k=a,b,c` or repeated `k`), in order, without repeats. */
export function compareSelection(param: string | string[] | undefined): DemoKitchen[] {
  const slugs = (Array.isArray(param) ? param : [param ?? ""]).flatMap((p) => p.split(","));
  const picked: DemoKitchen[] = [];
  for (const slug of slugs) {
    const kitchen = findDemoKitchen(slug.trim());
    if (kitchen && !picked.includes(kitchen)) picked.push(kitchen);
    if (picked.length === 3) break;
  }
  return picked;
}

/** Slug to name, for the compare tray. */
export const DEMO_KITCHEN_NAMES: Record<string, string> = Object.fromEntries(
  DEMO_KITCHENS.map((k) => [k.slug, k.name]),
);

/** Link to the compare page for some kitchens. */
export const compareHref = (slugs: readonly string[]) =>
  slugs.length ? `/demo/compare?k=${slugs.join(",")}` : "/demo/compare";

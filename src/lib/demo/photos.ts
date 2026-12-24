// Sample pictures for the made-up kitchens on /demo (founder, 2026-12-24: "on sample kitchens update the photos too").
// Illustrations made for us with Stable Diffusion XL, in the style of what real kitchens post (meal-prep bowls,
// Punjabi spreads, protein bowls), never anyone's real photos. Every page that shows them says they are samples.

import type { DemoKitchen } from "./kitchens";

export type SamplePhoto = { src: string; alt: string };

const photo = (name: string, alt: string): SamplePhoto => ({ src: `/images/samples/${name}.webp`, alt });

const VEG = {
  thali: photo("thali", "Small steel bowls of dal, sabzi, rice, raita and chutney."),
  punjabi: photo("punjabi", "A tray of steel bowls: paneer curry, dal, rice, pulao, salad and lime."),
  vegProtein: photo(
    "veg-protein",
    "A bowl of roasted chickpeas, paneer, black lentils, avocado, greens and rice.",
  ),
  paneerBowl: photo("paneer-bowl", "Grilled paneer with spiced chickpeas, greens and lemon."),
  lunchBox: photo("lunch-box", "A steel lunch tray of spinach, rice, roasted vegetables and chickpeas."),
  paneerTikka: photo("paneer-tikka", "Bowls of paneer tikka, rice, raita and chutney."),
} as const;

const NON_VEG = {
  tandoori: photo("tandoori", "A steel plate of tandoori chicken, rice, cucumber and greens, with chutney."),
  mealPrep: photo("meal-prep", "Steel meal-prep boxes of grilled chicken, rice, broccoli and chickpeas."),
  tikkaBowls: photo("tikka-bowls", "Bowls of chicken tikka over rice with tomato, cucumber and yogurt."),
  bowls: photo("bowls", "Steel bowls of grilled chicken and broccoli, chickpeas, rice and salad."),
  trays: photo("trays", "Grilled chicken with pasta, green beans and broccoli."),
  salmon: photo("salmon", "A salmon fillet over rice and spinach, with lemon."),
} as const;

/** Pictures that suit a cuisine, to lead with (the kitchen's name picks one, so a row of cards doesn't repeat). */
const LEADS: Record<string, readonly SamplePhoto[]> = {
  Punjabi: [VEG.punjabi, VEG.paneerTikka, NON_VEG.tandoori, VEG.thali],
  Gujarati: [VEG.thali, VEG.lunchBox],
  "North Indian": [VEG.thali, VEG.paneerTikka, VEG.lunchBox, NON_VEG.tikkaBowls],
  "South Indian": [VEG.lunchBox, VEG.thali],
  Hyderabadi: [NON_VEG.tandoori, NON_VEG.tikkaBowls],
  Bengali: [VEG.thali, NON_VEG.salmon],
  "Meal prep": [NON_VEG.mealPrep, NON_VEG.trays, NON_VEG.bowls, VEG.vegProtein],
};

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** 3 or 4 sample pictures for a made-up kitchen, led by one that suits its cuisine, the same every time.
 * Vegetarian-only kitchens never show meat or fish. */
export function samplePhotos(kitchen: Pick<DemoKitchen, "slug" | "cuisine" | "diets">): SamplePhoto[] {
  const vegOnly = !kitchen.diets.includes("non_veg");
  const pool: SamplePhoto[] = [...Object.values(VEG), ...(vegOnly ? [] : Object.values(NON_VEG))];
  const h = hash(kitchen.slug);
  const leads = (LEADS[kitchen.cuisine] ?? []).filter((p) => pool.includes(p));
  const first = leads.length > 0 ? leads[h % leads.length] : pool[h % pool.length];
  const rest = pool.filter((p) => p !== first);
  const count = 2 + (h % 2);
  const picked: SamplePhoto[] = [];
  for (let i = 0; picked.length < count; i++) {
    const p = rest[(h + i * 7) % rest.length];
    if (!picked.includes(p)) picked.push(p);
  }
  return [first, ...picked];
}

/** Every sample picture's file, for the test that checks they all exist. */
export const ALL_SAMPLE_PHOTOS = [...Object.values(VEG), ...Object.values(NON_VEG)];

// Round top-down plates on a transparent background, for the new desktop home page's kitchen carousel (founder,
// 2026-12-24: "see how clean it looks"). Made with Stable Diffusion XL like the other sample pictures; never anyone's
// real food. Vegetarian-only kitchens never get meat or fish.
const plate = (name: string, alt: string): SamplePhoto => ({ src: `/images/plates/${name}.webp`, alt });
const VEG_PLATES = {
  thali: plate("plate-thali", "A vegetarian thali: dal, paneer curry, sabzi, raita, rice and rotis."),
  paneer: plate("plate-paneer", "Paneer butter masala with rotis and onion."),
  dal: plate("plate-dal", "Dal tadka over rice with a cucumber and tomato salad."),
  dosa: plate("plate-dosa", "A masala dosa with coconut chutney and sambar."),
  punjabi: plate("plate-punjabi", "Rajma chawal with a buttered paratha and onion salad."),
} as const;
const MEAT_PLATES = {
  biryani: plate("plate-biryani", "Chicken biryani with raita and half a boiled egg."),
  fish: plate("plate-fish", "Bengali fish curry with rice and lime."),
} as const;
const PLATE_LEADS: Record<string, readonly SamplePhoto[]> = {
  Punjabi: [VEG_PLATES.punjabi, VEG_PLATES.paneer, VEG_PLATES.thali],
  Gujarati: [VEG_PLATES.thali, VEG_PLATES.dal],
  "North Indian": [VEG_PLATES.paneer, VEG_PLATES.dal, VEG_PLATES.thali],
  "South Indian": [VEG_PLATES.dosa],
  Hyderabadi: [MEAT_PLATES.biryani, VEG_PLATES.dal],
  Bengali: [MEAT_PLATES.fish, VEG_PLATES.thali],
};

/**
 * One plate picture for a made-up kitchen, suited to its cuisine and diets, the same every time. Pass `used` (the
 * plates already shown in a row) to avoid repeats: a suitable unused plate first, then any unused one the kitchen's
 * diets allow, and only then a repeat. Vegetarian-only kitchens never get meat or fish.
 */
export function samplePlate(
  kitchen: Pick<DemoKitchen, "slug" | "cuisine" | "diets">,
  used: ReadonlySet<string> = new Set(),
): SamplePhoto {
  const meat = kitchen.diets.includes("non_veg");
  const allowed = [...Object.values(VEG_PLATES), ...(meat ? Object.values(MEAT_PLATES) : [])];
  const suited = (PLATE_LEADS[kitchen.cuisine] ?? []).filter((p) => allowed.includes(p));
  const start = hash(kitchen.slug);
  const rotate = (list: readonly SamplePhoto[]) => list.map((_, k) => list[(start + k) % list.length]);
  const fresh = (list: readonly SamplePhoto[]) => rotate(list).find((p) => !used.has(p.src));
  return fresh(suited) ?? fresh(allowed) ?? rotate(suited.length ? suited : allowed)[0];
}

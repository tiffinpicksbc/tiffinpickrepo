import { z } from "zod";
import { ALLERGENS, type Allergen } from "@/lib/constants/allergens";

/**
 * Tiffy's menu reader (founder, 2026-12-24). A kitchen photographs its menu; Tiffy drafts each dish and the kitchen
 * checks every one before saving. What Tiffy says about food is only ever a suggestion: allergens it guessed are
 * shown as "please check", and the only diets it may suggest are vegetarian and non-vegetarian (never Jain, halal or
 * any claim it can't see). In a test Tiffy called butter roti gluten-free and missed its wheat, so obvious allergens
 * are also added from the dish's own words (`wordAllergens`) and never taken away.
 */

export const MAX_MENU_DISHES = 30;

/** Words on Indian and Canadian menus that mean a priority allergen is in the dish. */
const ALLERGEN_WORDS: Record<Allergen, RegExp> = {
  wheat:
    /\b(roti|rotis|chapati|chapatis|chapatti|naan|nan|paratha|parathas|parantha|puri|poori|bhatura|bhature|kulcha|maida|atta|wheat|samosa|samosas|bread|pav|pao|kachori|mathri|seviyan|vermicelli|semolina|suji|sooji|rava|upma|halwa|dalia|pasta|noodles?|biscuits?)\b/i,
  milk: /\b(paneer|ghee|butter|makhani|malai|cream|creamy|dahi|curd|yogh?urt|raita|lassi|kheer|khoya|khoa|mawa|rabri|rasmalai|gulab jamun|jamun|rasgulla|kulfi|milk|cheese|chaas|buttermilk|shrikhand|basundi|barfi|burfi|peda)\b/i,
  tree_nuts:
    /\b(cashews?|kaju|almonds?|badam|pistachios?|pista|walnuts?|akhrot|pine nuts?|chilgoza|nuts?)\b/i,
  peanuts: /\b(peanuts?|groundnuts?|moongphali|mungfali|singdana)\b/i,
  egg: /\b(eggs?|anda|omelett?e|bhurji|mayonnaise|mayo)\b/i,
  fish: /\b(fish|machhi|machli|macchi|salmon|tilapia|pomfret|surmai|basa|cod|tuna|sardines?|mackerel)\b/i,
  shellfish: /\b(prawns?|shrimps?|jhinga|crab|lobster|mussels?|clams?|squid|calamari|oysters?)\b/i,
  sesame: /\b(sesame|til|tahini|gingelly)\b/i,
  mustard: /\b(mustard|sarson|rai|kasundi)\b/i,
  soy: /\b(soy|soya|tofu|edamame|nutrela)\b/i,
  sulphites: /\b(wine|vinegar|dried apricots?|sulphites?|sulfites?)\b/i,
};

const MEAT_WORDS =
  /\b(chicken|murgh|mutton|lamb|goat|gosht|keema|beef|pork|meat|fish|machhi|machli|prawns?|shrimps?|jhinga|crab|eggs?|anda|omelett?e|bhurji|tandoori chicken|seekh)\b/i;

const allergenValues = ALLERGENS.map((a) => a.value) as [Allergen, ...Allergen[]];

/** Allergens the dish's own words show, whatever Tiffy guessed. */
export function wordAllergens(text: string): Allergen[] {
  return allergenValues.filter((a) => ALLERGEN_WORDS[a].test(text));
}

/** A list, or one value on its own (the model sometimes drops the brackets). */
const oneOrMany = z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string()).nullish());

const rawDish = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(600).optional().nullable(),
  diets: oneOrMany,
  likely_allergens: oneOrMany,
});

export type MenuDraftDish = {
  name: string;
  description: string;
  /** "veg" or "non_veg" only. */
  diets: ("veg" | "non_veg")[];
  /** Tiffy's guesses plus what the words show; the kitchen must check them. */
  contains: Allergen[];
};

const tidy = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max).trim();

/**
 * Turns Tiffy's answer into dishes the kitchen can check, or null when it isn't a menu Tiffy could read. Drops
 * anything that isn't a known allergen, duplicates and nameless rows; caps the count.
 */
export function parseMenuDraft(json: unknown): MenuDraftDish[] | null {
  const list = (json as { dishes?: unknown } | null)?.dishes;
  if (!Array.isArray(list)) return null;
  const seen = new Set<string>();
  const out: MenuDraftDish[] = [];
  for (const item of list) {
    const parsed = rawDish.safeParse(item);
    if (!parsed.success) continue;
    const name = tidy(parsed.data.name.replace(/\s*\(\d+\)\s*$/, ""), 80);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const description = tidy(parsed.data.description ?? "", 300);
    const words = `${name} ${description}`;
    const guessed = (parsed.data.likely_allergens ?? [])
      .map((a) => a.toLowerCase().replace(/\s+/g, "_"))
      .map((a) => (a === "eggs" ? "egg" : a === "crustaceans" || a === "molluscs" ? "shellfish" : a))
      .filter((a): a is Allergen => (allergenValues as string[]).includes(a));
    const contains = allergenValues.filter((a) => guessed.includes(a) || wordAllergens(words).includes(a));
    const saysMeat =
      MEAT_WORDS.test(words) || (parsed.data.diets ?? []).some((d) => /non.?veg|meat/i.test(d));
    const saysVeg = (parsed.data.diets ?? []).some((d) => /^(veg|vegetarian|vegan)$/i.test(d.trim()));
    const diets: MenuDraftDish["diets"] = saysMeat ? ["non_veg"] : saysVeg ? ["veg"] : [];
    out.push({ name, description, diets, contains });
    if (out.length >= MAX_MENU_DISHES) break;
  }
  return out;
}

/** What Tiffy is told. It sees only the photo; the kitchen's name or anyone's details are never sent. */
export const MENU_PROMPT = `You read photos of menus from home kitchens and small restaurants in Canada for Tiffin Picks.
Return only JSON, no other words: {"dishes":[{"name":string,"description":string,"diets":["vegetarian"|"non_veg"],"likely_allergens":[string]}]}
Rules:
- Only dishes you can actually read in the photo. Never invent or add dishes. Skip prices, phone numbers and headings.
- name: the dish name as written, in English letters.
- description: what the menu says it is, in plain English, at most 15 words. Empty if it says nothing.
- diets: "non_veg" if it has meat, chicken, fish, seafood or egg; "vegetarian" if clearly not; empty if unsure.
- likely_allergens: your guess from Health Canada's list (peanuts, tree_nuts, milk, egg, wheat, soy, sesame, mustard, fish, shellfish, sulphites). The cook will check them.
If the photo is not a menu, return {"dishes":[]}.`;

/** For dishes a cook describes in their own words, in any language (founder, 2026-12-24: language help). */
export const DESCRIBE_PROMPT = `A home cook in Canada describes the dishes they cook, in Punjabi, Hindi, Gujarati, Urdu, English or a mix.
Turn it into a menu for Tiffin Picks. Return only JSON, no other words: {"dishes":[{"name":string,"description":string,"diets":["vegetarian"|"non_veg"],"likely_allergens":[string]}]}
Rules:
- Only dishes they describe. Never invent or add dishes.
- name: the usual English-letter name Canadians see on Indian menus (for example "Sarson da Saag", "Rajma Chawal").
- description: plain English, at most 15 words, only what they said.
- diets: "non_veg" if it has meat, chicken, fish, seafood or egg; "vegetarian" if clearly not; empty if unsure.
- likely_allergens: your guess from Health Canada's list (peanuts, tree_nuts, milk, egg, wheat, soy, sesame, mustard, fish, shellfish, sulphites). The cook will check them.
If there are no dishes in the text, return {"dishes":[]}.`;

/** The longest description a cook can send at once. */
export const MAX_DESCRIBE_CHARS = 2000;

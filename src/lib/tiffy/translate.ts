/**
 * "Read this page in my language" for kitchens (founder, 2026-12-24: Punjabi, Hindi and Gujarati help). Tiffy
 * translates the page's words so an owner more at home in another language can follow it; the English page is
 * always what counts, and the owner still fills in forms in English.
 */

export const TRANSLATE_LANGS = [
  { value: "pa", label: "ਪੰਜਾਬੀ", english: "Punjabi", script: "Gurmukhi" },
  { value: "hi", label: "हिन्दी", english: "Hindi", script: "Devanagari" },
  { value: "gu", label: "ગુજરાતી", english: "Gujarati", script: "Gujarati" },
] as const;

export type TranslateLang = (typeof TRANSLATE_LANGS)[number]["value"];

export const isTranslateLang = (v: unknown): v is TranslateLang => TRANSLATE_LANGS.some((l) => l.value === v);

/** The most page text sent at once; longer pages are cut (forms repeat a lot of option names). */
export const MAX_TRANSLATE_CHARS = 6000;

/**
 * Kitchen pages that may be translated. Never pages with customers' names, addresses or phones (orders, deliveries,
 * problems), and never the agreement or contract, where a translation could be taken as the legal text.
 */
const ALLOWED = [
  /^\/kitchen$/,
  /^\/kitchen\/(menu|plans|delivery|gst|catering|earnings|payouts|reviews|prep|leave)$/,
];

/** Whether a kitchen page (path and its ?step=) may be translated. */
export function translatable(path: string, step?: string | null): boolean {
  if (path === "/kitchen" && step === "terms") return false;
  return ALLOWED.some((re) => re.test(path));
}

/** Text tidied for the model and the cache key: collapsed blank lines and spaces, cut to the limit. */
export function tidyPageText(text: string): string {
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_TRANSLATE_CHARS);
}

export function translatePrompt(lang: TranslateLang): string {
  const l = TRANSLATE_LANGS.find((x) => x.value === lang)!;
  return `Translate this page from a website for home kitchens into simple, friendly ${l.english} (${l.script} script), as you would explain it to a home cook.
Keep these as they are: dish names, kitchen names, numbers, dates, times, money amounts, email addresses, and the words "Tiffin Picks" and "Tiffy".
Keep one line of translation for each line of the text, in the same order. Return only the translation, no notes.`;
}

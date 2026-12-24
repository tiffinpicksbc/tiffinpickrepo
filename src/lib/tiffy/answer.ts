/** Tiffy, our AI helper (founder, 2026-12-24). Change the name here only. */
export const TIFFY = "Tiffy";

/** What each usage count is for, in words for the admin page. */
export const TIFFY_FEATURES: Record<string, string> = {
  menu_photo: "Reading kitchens' menu photos",
  dish_english: "Writing dishes in clear English",
  meal_finder: "\u201cWhat should I eat?\u201d search",
  translate: "Translating kitchen pages",
  review_summary: "Review summaries",
  admin_draft: "Admin drafts",
};

/** Cloudflare's free Workers AI allowance, in neurons a day (UTC). */
export const FREE_NEURONS_A_DAY = 10_000;

/** Why Tiffy could not answer, in words for the person waiting. */
export type TiffyRefusal = "off" | "limit" | "unavailable" | "failed";

export const TIFFY_REFUSAL_TEXT: Record<TiffyRefusal, string> = {
  off: `${TIFFY} is switched off right now. You can do this yourself below.`,
  limit: `${TIFFY} has done all it can for today. Please try again tomorrow, or do this yourself below.`,
  unavailable: `${TIFFY} isn't available here right now. You can do this yourself below.`,
  failed: `${TIFFY} couldn't do that just now. Please try again, or do this yourself below.`,
};

/** Text out of a Workers AI text-generation result, whichever shape the model returns. */
export function responseText(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const r = result as { response?: unknown; choices?: { message?: { content?: unknown } }[] };
  if (typeof r.response === "string") return r.response;
  if (r.response && typeof r.response === "object") return JSON.stringify(r.response);
  const c = r.choices?.[0]?.message?.content;
  return typeof c === "string" ? c : null;
}

/** Neurons the call used, as Workers AI reports them, or null when it doesn't say. */
export function responseNeurons(result: unknown): number | null {
  const n = (result as { usage?: { neurons?: unknown } } | null)?.usage?.neurons;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * The first JSON object in a model's answer, also when it is wrapped in a ```json fence or has words around it.
 * Returns null when there is none or it doesn't parse.
 */
export function extractJson(text: string | null): unknown {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

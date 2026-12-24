/**
 * Tiffy's one-line summary of a kitchen's reviews (founder, 2026-12-24). Made only from the kitchen's own visible
 * written reviews, at least `MIN_REVIEWS_TO_SUMMARIZE` of them, and never about safety, hygiene, health, permits or
 * anything we haven't checked (rules of the model: never claim food-safety inspection).
 */

export const MIN_REVIEWS_TO_SUMMARIZE = 3;
/** The newest written reviews sent, each cut to `REVIEW_CHARS`. */
export const REVIEWS_SENT = 30;
const REVIEW_CHARS = 400;

export const REVIEW_SUMMARY_PROMPT = `You summarize customer reviews of a home kitchen that sells tiffin (home-style meal) plans.
Write one plain sentence, at most 30 words, on what customers say most about taste, portions, variety and delivery timing.
Rules:
- Use only what the reviews say. Mention a complaint if several customers make it.
- Never mention food safety, hygiene, cleanliness, health, illness, allergies, permits, inspections, or anything about a named person.
- No quotation marks, no star ratings, no emojis. Return only the sentence.`;

/** Review comments ready to send: newest first, contact details removed, cut short. */
export function reviewsForSummary(comments: readonly string[]): string {
  return comments
    .slice(0, REVIEWS_SENT)
    .map((c) =>
      c
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "")
        .replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, REVIEW_CHARS),
    )
    .filter(Boolean)
    .map((c) => `- ${c}`)
    .join("\n");
}

/** Words a summary may never use: we don't check any of it, and it must not read as if we did. */
const NEVER =
  /\b(safe|safety|unsafe|hygien\w*|clean\w*|dirty|health\w*|sick|ill|illness|poison\w*|allerg\w*|permit\w*|inspect\w*|certif\w*|licen[cs]\w*|verified)\b/i;

/** Tiffy's sentence tidied, or null if it isn't one we can show. */
export function cleanSummary(text: string): string | null {
  const s = text
    .replace(/^["'“”\s-]+|["'“”\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length < 10 || s.length > 300 || NEVER.test(s) || /https?:|@/.test(s)) return null;
  return s;
}

"use server";

import { createHash } from "node:crypto";
import { logError } from "@/lib/log";
import { TIFFY, type TiffyRefusal } from "@/lib/tiffy/answer";
import { isTranslateLang, tidyPageText, translatable, translatePrompt } from "@/lib/tiffy/translate";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { allowRequest } from "@/server/rate-limit";
import { createServiceClient } from "@/server/supabase/service";
import { askTiffy } from "@/server/tiffy/ask";

export type TranslateState =
  { status: "idle" } | { status: "error"; message: string } | { status: "done"; lang: string; text: string };

const REFUSED: Record<TiffyRefusal, string> = {
  off: `${TIFFY} is switched off right now.`,
  limit: `${TIFFY} has done all it can for today. Please try again tomorrow.`,
  unavailable: `${TIFFY} isn't available here right now.`,
  failed: `${TIFFY} couldn't translate this page just now. Please try again.`,
};

/** New translations per kitchen a day; cached ones are free and don't count. */
const TRANSLATIONS_PER_DAY = 30;

/** Emails and phone numbers out of the text before it goes anywhere (pages we translate shouldn't have any). */
const scrub = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => (/@tiffinpicks\.ca$/i.test(m) ? m : "[email]"))
    .replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, "[phone]");

/**
 * Translates the words of a kitchen-portal page into Punjabi, Hindi or Gujarati. Only pages without customers'
 * details (`translatable`), only for signed-in kitchen owners, and each page text is translated once and reused.
 */
export async function translatePage(_prev: TranslateState, form: FormData): Promise<TranslateState> {
  const lang = form.get("lang");
  const path = String(form.get("path") ?? "");
  const step = form.get("step") ? String(form.get("step")) : null;
  if (!isTranslateLang(lang) || !translatable(path, step)) {
    return { status: "error", message: "This page can't be translated." };
  }
  const session = await kitchenOrNull();
  if (!session) return { status: "error", message: "Your session has ended. Please sign in again." };
  const text = scrub(tidyPageText(String(form.get("text") ?? "")));
  if (text.length < 10) return { status: "error", message: "There's nothing on this page to translate yet." };

  const key = createHash("sha256").update(`${lang}\n${text}`).digest("hex");
  const db = createServiceClient();
  const { data: cached } = await db
    .from("tiffy_translations")
    .select("translation")
    .eq("key", key)
    .maybeSingle();
  if (cached) return { status: "done", lang, text: cached.translation };

  if (!(await allowRequest(`tiffy-translate:${session.user.id}`, TRANSLATIONS_PER_DAY, 86_400))) {
    return {
      status: "error",
      message: `${TIFFY} has translated ${TRANSLATIONS_PER_DAY} pages for you today. Please try again tomorrow.`,
    };
  }
  const answer = await askTiffy({
    feature: "translate",
    // About 1 neuron per 30 letters in and out, rounded up.
    estimate: Math.ceil(20 + text.length / 15),
    maxTokens: 3000,
    system: translatePrompt(lang),
    user: text,
  });
  if (!answer.ok) return { status: "error", message: REFUSED[answer.reason] };
  const translation = answer.text.trim().slice(0, 20000);
  const { error } = await db.from("tiffy_translations").upsert({ key, lang, translation });
  if (error) logError("tiffy translation not cached", { code: error.code });
  return { status: "done", lang, text: translation };
}

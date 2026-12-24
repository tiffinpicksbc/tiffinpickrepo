"use server";

import { redirect } from "next/navigation";
import { extractJson } from "@/lib/tiffy/answer";
import {
  finderFoundSomething,
  finderHref,
  finderPrompt,
  MAX_FINDER_CHARS,
  parseFinder,
  wordsFinder,
  type FinderChoice,
} from "@/lib/tiffy/finder";
import { cityOptions } from "@/server/cities";
import { allowRequest } from "@/server/rate-limit";
import { askTiffy } from "@/server/tiffy/ask";

/** Emails and phone numbers out before anything goes to Tiffy: we never send anyone's contact details. */
const scrub = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, " ")
    .replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, " ");

/**
 * "What should I eat?" on the home page: turns what the visitor wrote into our browse filters and opens `/kitchens`
 * with them. Tiffy picks filters only; when it is off, busy or asked too often, plain word matching does the same.
 * Works without JavaScript (a plain form post and a redirect).
 */
export async function findMeals(form: FormData): Promise<void> {
  const text = scrub(String(form.get("q") ?? ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FINDER_CHARS);
  if (!text) redirect("/kitchens");
  const cities = await cityOptions();

  let choice: FinderChoice | null = null;
  if (await allowRequest("tiffy-finder", 20, 3600)) {
    const answer = await askTiffy({
      feature: "meal_finder",
      estimate: 25,
      maxTokens: 200,
      system: finderPrompt(cities),
      user: text,
    });
    if (answer.ok) choice = parseFinder(extractJson(answer.text), cities);
  }
  if (choice && finderFoundSomething(choice)) redirect(finderHref(choice, "tiffy"));
  const words = wordsFinder(text, cities);
  redirect(finderFoundSomething(words) ? finderHref(words, "words") : "/kitchens?asked=none");
}

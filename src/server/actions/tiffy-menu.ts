"use server";

import { logError } from "@/lib/log";
import { extractJson, TIFFY, TIFFY_REFUSAL_TEXT } from "@/lib/tiffy/answer";
import {
  DESCRIBE_PROMPT,
  MAX_DESCRIBE_CHARS,
  MENU_PROMPT,
  parseMenuDraft,
  type MenuDraftDish,
} from "@/lib/tiffy/menu";
import { detectDocumentType } from "@/lib/validation/kitchen";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { allowRequest } from "@/server/rate-limit";
import { askTiffy } from "@/server/tiffy/ask";

export type MenuReadState =
  { status: "idle" } | { status: "error"; message: string } | { status: "done"; dishes: MenuDraftDish[] };

/** The browser shrinks the photo first (`MenuPhotoReader`), so anything bigger than this isn't from our page. */
const MAX_BYTES = 1_500_000;
/** Reads per kitchen a day, so one kitchen can't use up everyone's free allowance. */
const READS_PER_DAY = 8;

/**
 * Reads a photo of the kitchen's menu with Tiffy and returns draft dishes for the owner to check. Saves nothing:
 * each dish is added only when the owner checks it and presses Add (the usual `saveDish`). The photo is not kept.
 */
export async function readMenuPhoto(_prev: MenuReadState, form: FormData): Promise<MenuReadState> {
  const session = await kitchenOrNull();
  if (!session?.kitchen) return { status: "error", message: "Your session has ended. Please sign in again." };
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Choose a photo of your menu first." };
  }
  if (file.size > MAX_BYTES) {
    return { status: "error", message: "That photo is too big. Please try a smaller one." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectDocumentType(bytes);
  if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type.mime)) {
    return { status: "error", message: "Please choose a photo (JPEG, PNG or WebP)." };
  }
  if (!(await allowRequest(`tiffy-menu:${session.kitchen.id}`, READS_PER_DAY, 86_400))) {
    return {
      status: "error",
      message: `${TIFFY} has read ${READS_PER_DAY} menus for you today. Please try again tomorrow, or add dishes yourself below.`,
    };
  }
  const answer = await askTiffy({
    feature: "menu_photo",
    estimate: 300,
    maxTokens: 2000,
    system: MENU_PROMPT,
    user: [
      { type: "text", text: "Read the dishes on this menu." },
      {
        type: "image_url",
        image_url: { url: `data:${type.mime};base64,${Buffer.from(bytes).toString("base64")}` },
      },
    ],
  });
  if (!answer.ok) return { status: "error", message: TIFFY_REFUSAL_TEXT[answer.reason] };
  const dishes = parseMenuDraft(extractJson(answer.text));
  if (!dishes) {
    logError("tiffy menu unreadable answer", { length: answer.text.length });
    return { status: "error", message: TIFFY_REFUSAL_TEXT.failed };
  }
  if (dishes.length === 0) {
    return {
      status: "error",
      message: `${TIFFY} couldn't find any dishes in that photo. Try a closer, brighter photo of the menu.`,
    };
  }
  return { status: "done", dishes };
}

/** Describes per kitchen a day: text is cheap, but one kitchen still can't use up everyone's allowance. */
const DESCRIBES_PER_DAY = 20;

/**
 * Turns dishes a kitchen describes in its own words and language into draft dishes in clear English, for the owner
 * to check and add one by one (the same cards as a menu photo). Saves nothing.
 */
export async function describeDishes(_prev: MenuReadState, form: FormData): Promise<MenuReadState> {
  const session = await kitchenOrNull();
  if (!session?.kitchen) return { status: "error", message: "Your session has ended. Please sign in again." };
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 3) return { status: "error", message: "Write a few words about your dishes first." };
  if (text.length > MAX_DESCRIBE_CHARS) {
    return {
      status: "error",
      message: `Please keep it under ${MAX_DESCRIBE_CHARS.toLocaleString("en-CA")} letters.`,
    };
  }
  if (!(await allowRequest(`tiffy-describe:${session.kitchen.id}`, DESCRIBES_PER_DAY, 86_400))) {
    return {
      status: "error",
      message: `${TIFFY} has done this ${DESCRIBES_PER_DAY} times for you today. Please try again tomorrow.`,
    };
  }
  const answer = await askTiffy({
    feature: "dish_english",
    estimate: 80,
    maxTokens: 1500,
    system: DESCRIBE_PROMPT,
    user: text,
  });
  if (!answer.ok) return { status: "error", message: TIFFY_REFUSAL_TEXT[answer.reason] };
  const dishes = parseMenuDraft(extractJson(answer.text));
  if (!dishes) {
    logError("tiffy describe unreadable answer", { length: answer.text.length });
    return { status: "error", message: TIFFY_REFUSAL_TEXT.failed };
  }
  if (dishes.length === 0) {
    return {
      status: "error",
      message: `${TIFFY} couldn't find any dishes in that. Try naming each dish and what's in it.`,
    };
  }
  return { status: "done", dishes };
}

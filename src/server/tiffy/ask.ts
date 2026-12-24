import "server-only";
import { logError } from "@/lib/log";
import { responseNeurons, responseText, type TiffyRefusal } from "@/lib/tiffy/answer";
import { createServiceClient } from "@/server/supabase/service";

/**
 * The one model Tiffy uses: reads photos and writes text, keeps no data (Cloudflare "zero data retention"), and is
 * on the free Workers plan. Text and images only, never anyone's name, email, phone or address.
 */
export const TIFFY_MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";

type Content =
  string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

export type TiffyRequest = {
  /** Short name for the usage count, like "menu_photo". */
  feature: string;
  /** Neurons booked before the call; the real number replaces it after. Keep it on the high side. */
  estimate: number;
  system: string;
  user: Content;
  maxTokens: number;
};

export type TiffyResult = { ok: true; text: string } | { ok: false; reason: TiffyRefusal };

async function workersAi() {
  try {
    const { env } = await import("cloudflare:workers");
    return env.AI ?? null;
  } catch {
    return null;
  }
}

/**
 * Asks Tiffy. Books the estimate against today's free allowance first (`tiffy_start`, refused when Tiffy is off or
 * the day's limit would be passed), then corrects the count with what the model used (`tiffy_finish`).
 */
export async function askTiffy(req: TiffyRequest): Promise<TiffyResult> {
  const ai = await workersAi();
  if (!ai) return { ok: false, reason: "unavailable" };
  const db = createServiceClient();
  const { data: allowed, error } = await db.rpc("tiffy_start", {
    p_feature: req.feature,
    p_estimate: req.estimate,
  });
  if (error) {
    logError("tiffy start failed", { feature: req.feature, code: error.code });
    return { ok: false, reason: "failed" };
  }
  if (!allowed) {
    const { data: on } = await db.from("platform_settings").select("tiffy_on").limit(1).maybeSingle();
    return { ok: false, reason: on?.tiffy_on === false ? "off" : "limit" };
  }
  let used = 0;
  try {
    const result = await ai.run(TIFFY_MODEL, {
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      max_tokens: req.maxTokens,
      temperature: 0.1,
    });
    used = responseNeurons(result) ?? req.estimate;
    const text = responseText(result);
    if (!text) {
      logError("tiffy empty answer", { feature: req.feature });
      return { ok: false, reason: "failed" };
    }
    return { ok: true, text };
  } catch (e) {
    logError("tiffy call failed", {
      feature: req.feature,
      message: e instanceof Error ? e.message.slice(0, 200) : "",
    });
    return { ok: false, reason: "failed" };
  } finally {
    const { error: finishError } = await db.rpc("tiffy_finish", {
      p_feature: req.feature,
      p_estimate: req.estimate,
      p_actual: used,
    });
    if (finishError) logError("tiffy finish failed", { feature: req.feature, code: finishError.code });
  }
}

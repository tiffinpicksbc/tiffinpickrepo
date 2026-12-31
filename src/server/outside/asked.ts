import "server-only";
import { ASKED_URL, readAsked, type Asked } from "@/lib/outside/asked";
import { logError } from "@/lib/log";

// Clever Puffin asks us to read the count at most about once a minute: kept for 60 s per Worker instance.
let kept: { at: number; asked: Map<string, Asked> } | null = null;

/** The shared people-waiting count by kitchen id; empty when Clever Puffin can't be reached (cards just hide it). */
export async function sharedAsked(): Promise<Map<string, Asked>> {
  if (kept && Date.now() - kept.at < 60_000) return kept.asked;
  try {
    const response = await fetch(ASKED_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) throw new Error(`asked answered ${response.status}`);
    kept = { at: Date.now(), asked: readAsked(await response.json()) };
  } catch (e) {
    logError("shared_asked_failed", { message: e instanceof Error ? e.message : "unknown" });
    kept = { at: Date.now(), asked: kept?.asked ?? new Map() };
  }
  return kept.asked;
}

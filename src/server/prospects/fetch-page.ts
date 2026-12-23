import "server-only";
import { extractProspect, type ProspectFound, readableWebsite } from "@/lib/prospects/extract";

const MAX_BYTES = 1_500_000;

/**
 * Reads a prospect's own website for "Check for updates": one GET, 10 seconds at most, HTML only, at most 1.5 MB.
 * Returns what the page mentions, or a plain reason it couldn't be read.
 */
export async function checkWebsite(website: string | null): Promise<ProspectFound | { error: string }> {
  const url = readableWebsite(website);
  if (!url)
    return { error: "No website we can read (social media and delivery apps need checking by hand)." };
  const page = await fetchPage(url);
  return typeof page === "string" ? extractProspect(page) : page;
}

/** One web page's HTML, or a plain reason it couldn't be read. Only for URLs readableWebsite() accepted. */
export async function fetchPage(url: URL, timeoutMs = 10_000): Promise<string | { error: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "user-agent": "TiffinPicksBot/1.0 (+https://tiffinpicks.ca)", accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { error: "Their website didn't answer." };
  }
  if (!response.ok) return { error: `Their website answered with an error (${response.status}).` };
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) {
    return { error: "Their website didn't send a web page." };
  }
  return readCapped(response);
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  const all = new Uint8Array(Math.min(size, MAX_BYTES));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, all.length - at);
    all.set(part, at);
    at += part.length;
    if (at >= all.length) break;
  }
  return new TextDecoder().decode(all);
}

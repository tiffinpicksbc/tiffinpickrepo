// Structured error logs for Cloudflare Workers Logs: one JSON object per line, so the dashboard can filter on
// `event`, `code` and ids, and alerts can count `level: "error"`. Logs must never hold personal data: values
// under personal keys are dropped and email addresses and phone numbers in text are masked. Ids are fine.

type Fields = Record<string, unknown>;

/** Keys whose values are personal or secret, whatever they hold. */
const PERSONAL_KEY =
  /e-?mail|phone|address|street|postal|contact|full_?name|first_?name|last_?name|token|secret|password|authorization|cookie|ip$/i;
const EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi;
// North American numbers in common shapes: +16045550100, 604-555-0100, (604) 555 0100.
const PHONE = /(?:\+?1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;

export function scrub(text: string): string {
  return text.replace(EMAIL, "[email]").replace(PHONE, "[phone]").slice(0, 500);
}

function clean(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined || typeof value === "number" || typeof value === "boolean") {
    return value ?? null;
  }
  if (typeof value === "string") return scrub(value);
  if (value instanceof Error) {
    const code = (value as { code?: unknown }).code;
    return {
      name: value.name,
      message: scrub(value.message),
      ...(code !== undefined && { code: clean(code) }),
    };
  }
  if (depth >= 2) return "[nested]"; // three levels are enough to find what failed
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => clean(v, depth + 1));
  if (typeof value === "object") return redact(value as Fields, depth + 1);
  return String(value);
}

/** Copy of `fields` without personal values. */
export function redact(fields: Fields, depth = 0): Fields {
  const out: Fields = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = PERSONAL_KEY.test(key) ? "[redacted]" : clean(value, depth);
  }
  return out;
}

/**
 * Logs an error as one line of JSON: `{"level":"error","event":"...", ...fields}`. Pass ids, codes and the
 * error itself; never emails, phone numbers or addresses (they are masked anyway).
 */
export function logError(event: string, fields: Fields = {}): void {
  console.error(JSON.stringify({ level: "error", event, ...redact(fields) }));
}

/** Logs a summary as one line of JSON, like logError but `"level":"info"`. Counts and codes only. */
export function logInfo(event: string, fields: Fields = {}): void {
  console.log(JSON.stringify({ level: "info", event, ...redact(fields) }));
}

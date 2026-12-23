import "server-only";
import { serverEnv } from "@/server/env";
import { logError } from "@/lib/log";

// The site's own emails (sign-in links come from Supabase Auth instead). Sent through Resend from
// hello@tiffinpicks.ca. Without RESEND_API_KEY nothing is sent and a line is logged, without the address, so
// local development and tests never send mail. Never throws: an email failing must not undo the action that
// caused it.

const FROM = "Tiffin Picks <hello@tiffinpicks.ca>";
const ENDPOINT = "https://api.resend.com/emails";

export type Email = {
  to: string;
  subject: string;
  /** Plain text. Kept short and readable; the HTML version is made from it. */
  text: string;
  /**
   * Same key, same email: Resend sends it once (24 hours), so a retried webhook or job never emails twice.
   * Use something like `order-confirmation/<order id>`.
   */
  idempotencyKey: string;
  /** Extra headers, such as List-Unsubscribe on outreach emails. */
  headers?: Record<string, string>;
};

export type EmailResult = { sent: true; id: string } | { sent: false; reason: "not_configured" | "failed" };

export async function sendEmail(email: Email): Promise<EmailResult> {
  const key = serverEnv.resendApiKey();
  if (!key) {
    console.info(
      JSON.stringify({ event: "email_skipped", reason: "not_configured", key: email.idempotencyKey }),
    );
    return { sent: false, reason: "not_configured" };
  }
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey.slice(0, 256),
      },
      body: JSON.stringify({
        from: FROM,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: textToHtml(email.text),
        ...(email.headers ? { headers: email.headers } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      logError("email failed", { status: response.status, key: email.idempotencyKey });
      return { sent: false, reason: "failed" };
    }
    const { id } = (await response.json()) as { id: string };
    return { sent: true, id };
  } catch (error) {
    logError("email failed", { error, key: email.idempotencyKey });
    return { sent: false, reason: "failed" };
  }
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Paragraphs from blank lines, links from bare https URLs. Everything else is escaped. */
export function textToHtml(text: string): string {
  const paragraphs = text
    .trim()
    .split(/\n{2,}/)
    .map((p) =>
      escape(p)
        .replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
        .replace(/\n/g, "<br>"),
    );
  return `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;line-height:1.5;color:#18181b">${paragraphs
    .map((p) => `<p>${p}</p>`)
    .join("")}</div>`;
}

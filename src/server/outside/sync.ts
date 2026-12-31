import "server-only";
import type { Json } from "@/lib/database.types";
import { logError } from "@/lib/log";
import { OUTSIDE_LIST_URL, outsideRows, priceChanges, type OutsidePlan } from "@/lib/outside/kitchens";
import { site } from "@/lib/site";
import { cityOptions } from "@/server/cities";
import { sendEmail } from "@/server/email";
import type { createServiceClient } from "@/server/supabase/service";

type Db = ReturnType<typeof createServiceClient>;

const MAX_BYTES = 2_000_000;

/** Clever Puffin's list, read once (15 s, at most 2 MB). */
async function fetchList(): Promise<unknown> {
  const response = await fetch(OUTSIDE_LIST_URL, {
    headers: { Accept: "application/json", "User-Agent": "TiffinPicks/1.0 (+https://tiffinpicks.ca)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`kitchen list answered ${response.status}`);
  const body = await response.text();
  if (body.length > MAX_BYTES) throw new Error("kitchen list too large");
  return JSON.parse(body);
}

/**
 * Copies the list into `outside_kitchens`: new and changed kitchens are written, ones gone from the list are hidden
 * (saves stay). A list that suddenly lost more than half our kitchens is treated as broken and hides nothing. Then
 * emails price changes to customers who saved that kitchen and ticked price alerts, one email per customer a day.
 */
export async function syncOutsideKitchens(db: Db, today: string): Promise<Record<string, Json>> {
  const { rows, skipped } = outsideRows(await fetchList(), await cityOptions());
  const { data: known, error } = await db.from("outside_kitchens").select("id, plans, removed_at");
  if (error) throw new Error(`outside_kitchens read failed: ${error.code}`);

  const now = new Date().toISOString();
  const listed = new Set(rows.map((r) => r.id));
  const active = known.filter((k) => !k.removed_at);
  const gone = active.filter((k) => !listed.has(k.id)).map((k) => k.id);
  const trusted = rows.length > 0 && gone.length <= active.length / 2;

  if (rows.length) {
    const { error: writeError } = await db.from("outside_kitchens").upsert(
      rows.map((r) => ({
        ...r,
        plans: r.plans as unknown as NonNullable<Json>,
        synced_at: now,
        removed_at: null,
      })),
    );
    if (writeError) throw new Error(`outside_kitchens write failed: ${writeError.code}`);
  }
  if (trusted && gone.length) {
    const { error: hideError } = await db.from("outside_kitchens").update({ removed_at: now }).in("id", gone);
    if (hideError) throw new Error(`outside_kitchens hide failed: ${hideError.code}`);
  }

  // Price changes against what we had while the kitchen was listed (none for a kitchen seen for the first time).
  const before = new Map(active.map((k) => [k.id, k.plans as unknown as OutsidePlan[]]));
  const changed = new Map<string, { name: string; website: string | null; lines: string[] }>();
  for (const r of rows) {
    const was = before.get(r.id);
    const lines = was ? priceChanges(was, r.plans) : [];
    if (lines.length) changed.set(r.id, { name: r.name, website: r.website, lines });
  }
  const alerts = changed.size ? await emailPriceAlerts(db, changed, today) : { emailed: 0, not_sent: "" };

  return {
    listed: rows.length,
    skipped,
    hidden: trusted ? gone.length : 0,
    held_back: trusted ? 0 : gone.length,
    price_changes: changed.size,
    ...alerts,
  };
}

async function emailPriceAlerts(
  db: Db,
  changed: Map<string, { name: string; website: string | null; lines: string[] }>,
  today: string,
): Promise<{ emailed: number; not_sent: string }> {
  const { data: settings } = await db
    .from("platform_settings")
    .select("business_mailing_address")
    .maybeSingle();
  const address = settings?.business_mailing_address?.trim();
  // CASL: every commercial email carries our mailing address; without one, nothing is sent.
  if (!address) return { emailed: 0, not_sent: "no mailing address" };
  const { data, error } = await db.rpc("price_alert_recipients", { p_kitchens: [...changed.keys()] });
  if (error) throw new Error(`price_alert_recipients failed: ${error.code}`);

  const byCustomer = new Map<string, { email: string; token: string; kitchens: string[] }>();
  for (const r of data) {
    const c = byCustomer.get(r.customer_id) ?? { email: r.email, token: r.unsubscribe_token, kitchens: [] };
    c.kitchens.push(r.kitchen_id);
    byCustomer.set(r.customer_id, c);
  }
  let emailed = 0;
  for (const [customerId, c] of byCustomer) {
    const stopLink = `${site.url}/stop-price-alerts?t=${c.token}`;
    const parts = c.kitchens.map((id) => {
      const k = changed.get(id)!;
      return [`${k.name} (not on Tiffin Picks yet)`, ...k.lines.map((l) => `- ${l}`), k.website ?? ""]
        .filter(Boolean)
        .join("\n");
    });
    const sent = await sendEmail({
      to: c.email,
      subject:
        c.kitchens.length === 1
          ? `New prices at ${changed.get(c.kitchens[0])!.name}`
          : "New prices at kitchens you saved",
      idempotencyKey: `price-alert/${today}/${customerId}`,
      headers: { "List-Unsubscribe": `<${stopLink}>, <mailto:${site.contactEmail}?subject=stop>` },
      text: [
        "Prices changed at a kitchen you saved on Tiffin Picks:",
        ...parts,
        "These prices are what the kitchen's own website says, as read by Clever Puffin's Tiffin Finder. Check with the kitchen before you order.",
        `Your saved kitchens: ${site.url}/account#saved-kitchens`,
        [
          "You get this email because you ticked price alerts on Tiffin Picks.",
          `Stop price alerts: ${stopLink}`,
          `Tiffin Picks, ${address}`,
        ].join("\n"),
      ].join("\n\n"),
    });
    if (sent.sent) emailed++;
    else if (sent.reason === "failed") logError("price_alert_failed", { kitchens: c.kitchens.length });
  }
  return { emailed, not_sent: "" };
}

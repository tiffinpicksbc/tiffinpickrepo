"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import { safeAccountNext } from "@/lib/marketplace/orders";
import { outsideKitchenId, PRICE_ALERT_CONSENT, PRICE_ALERT_CONSENT_VERSION } from "@/lib/outside/kitchens";
import { serverEnv } from "@/server/env";
import { createSessionClient } from "@/server/supabase/session";

// Kitchens not on Tiffin Picks yet: save, ask them to join, price alerts. Buttons post forms, so a link opened by a
// mail scanner or a prefetch never saves or asks anything. Signed out, they go to sign-in and come back to /save.

async function signedIn(id: string, ask: boolean) {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const back = `/save?kitchen=${id}${ask ? "&ask=1" : ""}`;
    redirect(`/account/login?next=${encodeURIComponent(back)}`);
  }
  return supabase;
}

const form = z.object({ kitchen: outsideKitchenId, back: z.string().max(300).optional() });

function backTo(back: string | undefined, id: string, done: string): never {
  const path = safeAccountNext(back ?? "");
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set("done", done);
  params.set("k", id);
  redirect(`${base}?${params}#outside-${id}`);
}

export async function saveOutsideKitchen(data: FormData): Promise<void> {
  const parsed = form.safeParse({ kitchen: data.get("kitchen"), back: data.get("back") ?? undefined });
  if (!parsed.success) redirect("/kitchens");
  const { kitchen, back } = parsed.data;
  const supabase = await signedIn(kitchen, false);
  const { error } = await supabase.rpc("save_outside_kitchen", { p_id: kitchen, p_saved: true });
  if (error) logError("save_outside_kitchen failed", { code: error.code });
  revalidatePath("/account");
  backTo(back, kitchen, error ? "error" : "saved");
}

export async function removeOutsideKitchen(data: FormData): Promise<void> {
  const parsed = form.safeParse({ kitchen: data.get("kitchen"), back: data.get("back") ?? undefined });
  if (!parsed.success) redirect("/account");
  const { kitchen, back } = parsed.data;
  const supabase = await signedIn(kitchen, false);
  const { error } = await supabase.rpc("save_outside_kitchen", { p_id: kitchen, p_saved: false });
  if (error) logError("save_outside_kitchen failed", { code: error.code });
  revalidatePath("/account");
  backTo(back, kitchen, error ? "error" : "removed");
}

export async function askOutsideKitchen(data: FormData): Promise<void> {
  const parsed = form.safeParse({ kitchen: data.get("kitchen"), back: data.get("back") ?? undefined });
  if (!parsed.success) redirect("/kitchens");
  const { kitchen, back } = parsed.data;
  const supabase = await signedIn(kitchen, true);
  const { error } = await supabase.rpc("request_outside_kitchen", { p_id: kitchen });
  if (error) logError("request_outside_kitchen failed", { code: error.code });
  revalidatePath("/account");
  backTo(back, kitchen, error ? "error" : "asked");
}

/** After the browser added to Clever Puffin's count: note it on the account too, if signed in (no redirect). */
export async function noteOutsideAsk(kitchen: string): Promise<void> {
  const id = outsideKitchenId.safeParse(kitchen);
  if (!id.success) return;
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.rpc("request_outside_kitchen", { p_id: id.data });
  if (error && error.code !== "P0002") logError("request_outside_kitchen failed", { code: error.code });
}

export async function setPriceAlerts(data: FormData): Promise<void> {
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/account/login?next=/account");
  const on = data.get("alerts") === "on";
  const { error } = await supabase.rpc("set_price_alerts", {
    p_on: on,
    p_consent_text: on ? PRICE_ALERT_CONSENT : "",
    p_consent_version: on ? PRICE_ALERT_CONSENT_VERSION : "",
  });
  if (error) logError("set_price_alerts failed", { code: error.code });
  revalidatePath("/account");
  redirect(`/account?alerts=${error ? "error" : on ? "on" : "off"}#saved-kitchens`);
}

/** The stop link in price alerts. Opening the page changes nothing; this button does. */
export async function stopPriceAlerts(data: FormData): Promise<void> {
  const token = z.uuid().safeParse(data.get("t"));
  if (!token.success) redirect("/stop-price-alerts?done=0");
  const supabase = createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: ok, error } = await supabase.rpc("stop_price_alerts", { p_token: token.data });
  if (error) logError("stop_price_alerts failed", { code: error.code });
  redirect(`/stop-price-alerts?done=${ok ? 1 : 0}`);
}

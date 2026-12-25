import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import { KITCHEN_LINK_COOKIE, isKitchenInviteCode } from "@/lib/marketplace/kitchen-link";
import { serverEnv } from "@/server/env";

/**
 * A kitchen's own invite link or QR code (/k/<code>): remembers the kitchen for kitchen_link_days in a cookie, then
 * opens its page (or sign-up while it isn't listed yet). Checkout reads the cookie (note_kitchen_link()).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const headers = new Headers({ Location: "/signup", "Cache-Control": "no-store" });
  if (isKitchenInviteCode(code)) {
    const db = createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.rpc("kitchen_invite", { p_code: code });
    if (error) logError("kitchen_invite failed", { code: error.code });
    const kitchen = data?.[0];
    if (kitchen) {
      headers.append(
        "Set-Cookie",
        `${KITCHEN_LINK_COOKIE}=${code.toUpperCase()}; Path=/; Max-Age=${60 * 60 * 24 * kitchen.link_days}; HttpOnly; SameSite=Lax; Secure`,
      );
      if (kitchen.listed) headers.set("Location", `/kitchens/${kitchen.slug}?via=kitchen`);
    }
  }
  return new Response(null, { status: 303, headers });
}

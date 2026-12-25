import "server-only";
import type { CommissionModel } from "@/lib/marketplace/kitchen-link";
import { createServiceClient } from "@/server/supabase/service";

/** The commission model in force (platform settings; numbers only). */
export async function commissionModel(): Promise<CommissionModel> {
  const { data: s, error } = await createServiceClient()
    .from("platform_settings")
    .select(
      "default_commission_bps, found_intro_months, found_later_commission_bps, own_customer_commission_bps, kitchen_link_days, own_claim_days",
    )
    .single();
  if (error || !s) throw new Error("platform_settings row is missing");
  return {
    foundBps: s.default_commission_bps,
    foundIntroMonths: s.found_intro_months,
    foundLaterBps: s.found_later_commission_bps,
    ownBps: s.own_customer_commission_bps,
    linkDays: s.kitchen_link_days,
    claimDays: s.own_claim_days,
  };
}

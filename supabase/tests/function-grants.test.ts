import type pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connect } from "./helpers";

// Every function anyone can call through the API is listed here on purpose. A new function is callable by
// PUBLIC unless its migration revokes that, so this test fails until the new function is either locked down
// (revoke ... from public, anon, authenticated; grant to the roles that need it) or added below deliberately.

let db: pg.Client;
beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});

const callable = async (role: string, securityDefinerOnly: boolean) =>
  (
    await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege($1, p.oid, 'execute') and ($2 = false or p.prosecdef)
       order by 1`,
      [role, securityDefinerOnly],
    )
  ).rows.map((r) => r.proname as string);

it("signed-out visitors can call only the public browse and checkout-preview functions", async () => {
  expect(await callable("anon", false)).toEqual([
    "all_allergens",
    "all_dish_diets",
    "checkout_preview",
    "city_orders_open",
    "credit_rules",
    "home_design",
    "is_allergen",
    "is_dish_diet",
    "kitchen_invite",
    "kitchen_ratings",
    "kitchen_review_summary",
    "kitchen_reviews",
    "live_kitchen",
    "live_kitchens",
    "open_cities",
    "order_rules",
    "prospect_city_counts",
    "prospect_unsubscribe",
    "service_city_list",
    "slugify",
    "vancouver_today",
    "vendor_is_listed",
    "vendor_is_live",
  ]);
});

it("signed-in users can call only these privileged functions, each of which checks who is calling", async () => {
  expect(await callable("authenticated", true)).toEqual([
    "accept_catering_quote",
    "accept_order",
    "accept_vendor_agreement",
    "add_community",
    "add_found_communities",
    "add_found_prospects",
    "add_prospect",
    "add_service_city",
    "admin_cancel_kitchen_leaving",
    "admin_metrics",
    "answer_issue",
    "answer_kitchen_claim",
    "apply_prospect_check",
    "approve_payout",
    "cancel_my_order",
    "checkout_details",
    "checkout_preview",
    "city_coverage",
    "city_orders_open",
    "claim_own_customer",
    "close_my_catering_request",
    "create_catering_request",
    "create_my_kitchen",
    "credit_rules",
    "decline_order",
    "delete_my_account",
    "dispatch_delivery",
    "home_design",
    "is_admin",
    "is_service_city",
    "is_tester",
    "join_kitchen_waitlist",
    "kitchen_catering_requests",
    "kitchen_health",
    "kitchen_invite",
    "kitchen_payable",
    "kitchen_ratings",
    "kitchen_review_summary",
    "kitchen_reviews",
    "kitchen_waitlist_count",
    "leave_kitchen_waitlist",
    "leave_tiffin_picks",
    "live_kitchen",
    "live_kitchens",
    "live_test_kitchens",
    "mark_delivered",
    "mark_delivery_failed",
    "my_catering_request",
    "my_credit_for_plan",
    "my_credits",
    "my_kitchen_claims",
    "my_kitchen_invite_code",
    "my_order",
    "my_orders",
    "my_referrals",
    "my_terms_accepted",
    "note_kitchen_link",
    "open_cities",
    "order_rules",
    "owns_vendor",
    "pause_my_order",
    "place_order",
    "prospect_city_counts",
    "prospect_emailable",
    "prospect_unsubscribe",
    "record_prospect_check",
    "record_prospect_email",
    "report_issue",
    "resolve_reconciliation_finding",
    "resume_my_order",
    "review_kitchen",
    "review_my_order",
    "save_kitchen_contract",
    "save_kitchen_rule_book",
    "save_plan_template",
    "send_catering_quote",
    "send_kitchen_contract",
    "service_city_list",
    "set_business_mailing_address",
    "set_cancel_notice",
    "set_city_centre",
    "set_city_orders_open",
    "set_commission_model",
    "set_community_status",
    "set_credit_rules",
    "set_home_design",
    "set_kitchen_test",
    "set_plan_template_active",
    "set_prospect_status",
    "set_referral_rules",
    "set_review_hidden",
    "set_tiffy_settings",
    "share_kitchen_rule_book",
    "sign_kitchen_contract",
    "skip_my_meal",
    "skip_payout",
    "submit_my_kitchen",
    "vendor_is_listed",
    "vendor_terms",
    "withdraw_catering_quote",
    "withdraw_kitchen_contract",
  ]);
});

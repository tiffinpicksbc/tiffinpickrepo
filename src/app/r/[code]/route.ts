import { REFERRAL_COOKIE, isReferralCode } from "@/lib/marketplace/credits";

/**
 * An invite link (/r/<code>): remembers the code for 30 days in a cookie, then opens the waitlist. The waitlist
 * action records the referral when this browser joins (record_referral(); unknown codes are ignored there).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const headers = new Headers({ Location: "/?invited=1#join", "Cache-Control": "no-store" });
  if (isReferralCode(code)) {
    headers.append(
      "Set-Cookie",
      `${REFERRAL_COOKIE}=${code.toUpperCase()}; Path=/; Max-Age=${60 * 60 * 24 * 30}; HttpOnly; SameSite=Lax; Secure`,
    );
  }
  return new Response(null, { status: 303, headers });
}

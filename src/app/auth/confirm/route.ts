import type { EmailOtpType } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createSessionClient } from "@/server/supabase/session";

/** Completes a magic-link sign-in (PKCE code or token hash) and redirects. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = searchParams.get("next");
  // Only allow same-site relative redirects.
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";

  const supabase = await createSessionClient();
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("missing token") };

  // A relative Location keeps the browser on the host it used, where the
  // session cookie was just set (an absolute URL could switch hosts).
  return new Response(null, {
    status: 303,
    headers: {
      Location: error ? `${loginFor(target)}?error=link` : target,
    },
  });
}

/** The sign-in page for the area a link was meant for. */
function loginFor(target: string) {
  if (target.startsWith("/kitchen/") || target === "/kitchen") return "/kitchen/login";
  if (target.startsWith("/account") || target.startsWith("/kitchens")) return "/account/login";
  return "/admin/login";
}

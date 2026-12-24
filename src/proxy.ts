import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends plain-http visits to https. Then keeps a signed-in visitor's Supabase session fresh on every page, so they stay signed in (the access token
 * lasts an hour; the refresh token renews it). Visitors without an auth cookie skip the call entirely.
 */
export async function proxy(request: NextRequest) {
  // Always the secure address (founder, 2026-12-24: a phone opened http://tiffinpicks.ca and showed "Not Secure").
  // Only on our own domains: local and test servers run on plain http.
  const insecure =
    request.nextUrl.protocol === "http:" || request.headers.get("x-forwarded-proto") === "http";
  if (insecure && /(^|\.)tiffinpicks\.(ca|com)$/.test(request.nextUrl.hostname)) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.port = "";
    return NextResponse.redirect(url, 308);
  }
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"))) {
    return response;
  }
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    },
  );
  // Revalidates the token with Supabase Auth and refreshes cookies if needed.
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Every page, not static files or the Stripe and job endpoints.
  matcher: [
    "/((?!_next/|api/|favicon|icon|apple-icon|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
  ],
};

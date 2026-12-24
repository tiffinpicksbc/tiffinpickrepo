import "server-only";

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

/**
 * Server-side configuration. Never import this file from a client component.
 * NEXT_PUBLIC_* values must be referenced literally so the build can inline them;
 * the two secrets are read at runtime (Cloudflare Worker secrets via process.env).
 */
export const serverEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: () =>
    required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  rateLimitSalt: () => required("RATE_LIMIT_SALT", process.env.RATE_LIMIT_SALT),
  /** Resend API key for the site's own emails (order confirmations and so on), or null to only log them. */
  resendApiKey: () => process.env.RESEND_API_KEY || null,
  /** Stripe secret key, or null when payments are not set up on this deployment yet. */
  stripeSecretKey: () => process.env.STRIPE_SECRET_KEY || null,
  /** Publishable (pk_test_) key: public by design, sent to the browser for Connect.js. */
  stripePublishableKey: () => process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || null,
  /**
   * Signing secrets of the webhook destinations: snapshot events for the platform account and for connected
   * accounts, and thin (v2) events. Each is optional; a request must verify against one of them.
   */
  stripeWebhookSecrets: () =>
    [
      process.env.STRIPE_WEBHOOK_SECRET,
      process.env.STRIPE_CONNECT_WEBHOOK_SECRET,
      process.env.STRIPE_THIN_WEBHOOK_SECRET,
    ].filter((s): s is string => !!s),
  /**
   * Bearer token the scheduled-jobs workflow sends to /api/jobs/<name>, or null while it is not set (the job
   * routes then refuse every call). Declared as a Worker secret in cloudflare.config.ts.
   */
  jobsSecret: () => process.env.JOBS_SECRET || null,
  /**
   * Our own Google OAuth client for "Continue with Google" on tiffinpicks.ca (so Google shows our address, not
   * Supabase's). Both or neither; while unset, Google sign-in goes through Supabase's address.
   */
  googleClient: () =>
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET }
      : null,
  /** Brave Search API key for "Find more" on /admin/prospects, or null while it is not set (the button says so). */
  braveSearchApiKey: () => process.env.BRAVE_SEARCH_API_KEY || null,
};

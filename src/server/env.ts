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
  /** Stripe secret key, or null when payments are not set up on this deployment yet. */
  stripeSecretKey: () => process.env.STRIPE_SECRET_KEY || null,
  stripeWebhookSecret: () => process.env.STRIPE_WEBHOOK_SECRET || null,
};

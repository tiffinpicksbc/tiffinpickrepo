import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

// Local Supabase only.
export const service = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

export async function sql(query: string, params: unknown[] = []) {
  const db = new pg.Client({
    connectionString:
      process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  });
  await db.connect();
  try {
    return (await db.query(query, params)).rows;
  } finally {
    await db.end();
  }
}

/** Every test submits from 127.0.0.1, so reset the rate-limit counters between tests. */
export const resetRateLimits = () => sql("delete from public.rate_limits");

export const uniqueEmail = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.invalid`;

/** Fails on any WCAG 2.1 A/AA violation that axe can detect. */
export async function expectAccessible(page: Page) {
  // Colours are checked as they finally look: wait for one-off animations (fade-ins) to end; endless ones, like the
  // delivery car, are left running.
  await page
    .waitForFunction(
      () =>
        document
          .getAnimations()
          .every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity),
      undefined,
      { timeout: 5000 },
    )
    .catch(() => {});
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
}

/** Our alert messages (Next.js also renders an empty role="alert" route announcer). */
export const formAlert = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

/** Creates a user (optionally an admin) and signs the browser in with a magic-link token, landing on `next`. */
export async function signInWithLink(page: Page, opts: { admin?: boolean; next: string; email?: string }) {
  const email = opts.email ?? uniqueEmail(opts.admin ? "admin" : "user");
  const auth = service().auth.admin;
  const { data: created, error } = await auth.createUser({ email, email_confirm: true });
  if (error) throw error;
  if (opts.admin) await sql("update public.profiles set role = 'admin' where id = $1", [created.user.id]);
  const { data: link, error: linkError } = await auth.generateLink({ type: "magiclink", email });
  if (linkError) throw linkError;
  await page.goto(
    `/auth/confirm?token_hash=${link.properties.hashed_token}&type=magiclink&next=${opts.next}`,
  );
  return { id: created.user.id, email };
}

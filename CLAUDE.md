# Tiffin Picks — project guide for Claude Code

> Status: DRAFT, awaiting founder approval. Keep this file current as decisions are made.

## What we are building

Tiffin Picks (tiffinpicks.ca; tiffinpicks.com redirects) is a marketplace where students and other
customers in Metro Vancouver and the Fraser Valley compare and order Indian tiffin and catering from
local kitchens. We are a marketplace, not a food provider: **we do not cook and we do not deliver.**
Vendors deliver their own orders. Students first, then professionals, families and event hosts.

Three surfaces, one backend: customer app (mobile-first PWA), vendor portal, admin console.

## Phases

- **Phase 1 (current):** landing page, student waitlist, vendor interest form, admin demand dashboard
  with CSV export, legal placeholder pages, SEO, analytics, CI.
- **Phase 2:** MVP marketplace. Plan only, after the founder accepts Phase 1. Do not start building it.

## Rules of the model (never change without asking the founder)

- Vendors deliver. No driver app, no live GPS tracking.
- Only admin-approved vendors with valid permits go live. Show "permit checked" / "Verified" only when
  an admin has reviewed that vendor's documents. Never claim vendors are "food-safety inspected".
- Payments via Stripe Connect, **test mode only** until the founder says otherwise. Commission rate lives
  in the database, never hard-coded. Refunds for vendor failures come off that vendor's next payout.
- Not in the MVP: unverified vendors, cash on delivery, loyalty, in-app chat, native apps.

## Stack

- Next.js (App Router), TypeScript `strict`, Tailwind CSS, shadcn/ui (Radix) components.
- Supabase (Canada Central region): Postgres, Auth, RLS, Storage. Schema changes **only** via
  migrations in `supabase/migrations` — never by hand in the dashboard.
- Zod for all server-side validation. Vitest (unit + RLS tests), Playwright (E2E).
- ESLint + Prettier. GitHub Actions on every PR: lint, type-check, unit tests, RLS tests, E2E.
- Hosting: Vercel with preview deployments per branch.

## Commands

<!-- Filled in once the scaffold exists. -->

```bash
pnpm dev            # run the app locally
pnpm lint           # ESLint
pnpm typecheck      # tsc --noEmit
pnpm test           # Vitest unit tests
pnpm test:db        # RLS / database tests against local Supabase
pnpm test:e2e       # Playwright
supabase start      # local Supabase stack (needs Docker)
supabase db reset   # re-apply migrations + seed locally
supabase migration new <name>
```

## Conventions

- Mobile-first: design and test at 360px wide first. WCAG 2.1 AA basics on every page.
- Small, typed components. No dead code, no unused dependencies.
- Server-only code lives in `src/server/` and imports `server-only`. The Supabase **service-role key is
  never imported into client code** and never prefixed `NEXT_PUBLIC_`.
- Every table has RLS enabled with explicit policies per role (anon, customer, vendor, admin), and
  each policy has a test.
- Money: integer cents plus a `currency` column (`CAD`). Timestamps: `timestamptz`, UTC.
  Soft delete (`deleted_at`) where history matters.
- Admin actions write to `audit_log`.
- Email consent (CASL): checkbox unchecked by default; store consent text, version and timestamp.
- Legal pages and vendor agreement are placeholders marked **DRAFT — must be reviewed by a BC lawyer**.
  Health-authority permit rules carry a TODO to confirm with Fraser Health and Vancouver Coastal Health.
  Never write legal text and present it as final.
- Seed data is for local development only, clearly labelled SAMPLE, never loaded in production.
- Secrets: `.env.local` only (git-ignored). Commit `.env.example` with names, no values.

## Git workflow

- One branch per phase or feature (`phase-1/<feature>`), small commits, pull requests into `main`.
- Stop for founder review at the end of each phase.

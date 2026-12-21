# Tiffin Picks

Compare and order tiffin and catering from local kitchens in Metro Vancouver and the Fraser Valley.
Primary domain: **tiffinpicks.ca** (tiffinpicks.com redirects to it).

**Status: Phase 1.** Landing page, student waitlist, vendor interest form and a private admin
dashboard that shows demand per area. The marketplace (Phase 2) is not built yet.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript (strict) · Tailwind CSS 4 · Supabase
(Postgres, Auth, RLS) · Zod · Vitest · Playwright with axe · GitHub Actions · Vercel.

## How the data is protected

- **Row Level Security is on for every table.** CI fails if a table in `public` does not have it.
- **The public forms never write with the public key.** A server action validates the input (Zod), checks
  the hidden honeypot field and a per-IP rate limit (5 per 10 minutes, IPs stored only as salted hashes),
  then inserts with the service-role key. The `anon` role has no access to any table, so nobody can skip
  those checks by calling Supabase directly.
- **Admins read through RLS.** The dashboard uses the admin's own session. Policies allow reads only when
  `profiles.role = 'admin'`. Admin CSV exports are written to the append-only `audit_log`.
- **Data minimisation.** Only the first 3 characters of a postal code are stored. Email consent (CASL) is
  opt-in. Each opt-in stores the exact wording, its version and a timestamp.
- **The browser never talks to Supabase.** The service-role key is only read in `src/server/`, which imports
  `server-only`. The Content-Security-Policy allows connections only to this site and Plausible.

## Local development

Requires Node 20+, pnpm and Docker.

```bash
pnpm install
```

```bash
pnpm exec supabase start
```

That starts a local Supabase stack, applies `supabase/migrations` and loads `supabase/seed.sql` (sample
data, local only). Then create `.env.local`:

```bash
cp .env.example .env.local
```

Fill it in from `pnpm exec supabase status -o env`: `API_URL`, `PUBLISHABLE_KEY` and `SECRET_KEY`, and set
`NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000` and `RATE_LIMIT_SALT` (`openssl rand -hex 32`).

```bash
pnpm dev
```

Open http://127.0.0.1:3000 (use `127.0.0.1`, not `localhost`, so sign-in cookies match).

### Signing in to the admin dashboard locally

1. Go to http://127.0.0.1:3000/admin/login and request a link for an email address.
   Accounts are never created from this form, so first create the user in local Studio, or use the SQL
   in "Make someone an admin" below after they exist.
2. Local emails are caught by Mailpit at http://127.0.0.1:54324.

## Commands

| Command                     | What it does                                                                |
| --------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                  | Run the app locally                                                         |
| `pnpm build` / `pnpm start` | Production build and server                                                 |
| `pnpm lint` / `pnpm format` | ESLint / Prettier                                                           |
| `pnpm typecheck`            | TypeScript, including generated route types                                 |
| `pnpm test`                 | Unit tests (validation, CSV export, demand matching)                        |
| `pnpm test:db`              | RLS and constraint tests against local Supabase                             |
| `pnpm test:e2e`             | Playwright on a phone and a desktop viewport, with axe accessibility checks |
| `pnpm db:reset`             | Re-apply all migrations and sample seed data locally                        |
| `pnpm db:types`             | Regenerate `src/lib/database.types.ts` from the local schema                |

## Database changes

Never change the schema in the Supabase dashboard. Always use a migration:

```bash
pnpm exec supabase migration new describe_the_change
```

Then edit the new file, run `pnpm db:reset && pnpm db:types && pnpm test:db`, and commit the migration and
the regenerated types together.

## Hosted Supabase (Canada Central)

One-time set-up, run by the founder:

```bash
pnpm exec supabase login
```

```bash
pnpm exec supabase link --project-ref <your-project-ref>
```

```bash
pnpm exec supabase db push
```

`db push` applies migrations only. Sample seed data is never sent to the hosted project.

In the Supabase dashboard, under **Authentication → URL Configuration**:

- **Site URL:** `https://tiffinpicks.ca`
- **Redirect URLs:** `https://tiffinpicks.ca/auth/confirm` and your Vercel preview pattern, for example
  `https://*-<your-team>.vercel.app/auth/confirm`.

### Make someone an admin

The admin signs in once, or you add the user under **Authentication → Users**. Then run this in the SQL
editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'founder@example.com');
```

Roles cannot be changed from the app, not even by an admin.

## Deploying to Vercel

1. Import the GitHub repository in Vercel. The framework preset is detected automatically.
2. Add these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Production and Preview.
   - `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_SALT`: Production and Preview, marked **Sensitive**.
   - `NEXT_PUBLIC_SITE_URL=https://tiffinpicks.ca`: **Production only.** Previews use their own URL.
   - `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=tiffinpicks.ca`: Production only, after adding the site in Plausible.
3. Add the domains `tiffinpicks.ca`, `tiffinpicks.com` and `www.tiffinpicks.com`. The app redirects the
   others to `tiffinpicks.ca`.

Every pull request then gets a preview deployment.

## Open legal and compliance items

These are placeholders, not final text. Search the code for `TODO(legal)` and `TODO(compliance)`.

- The privacy policy, terms and CASL consent wording must be reviewed by a BC lawyer.
- Permit requirements must be confirmed with Fraser Health and Vancouver Coastal Health.
- "Permit checked" may be shown only for vendors whose documents an admin has reviewed. Phase 2 builds
  that review.

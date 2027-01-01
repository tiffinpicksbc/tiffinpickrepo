# Tiffin Picks — project guide for Claude Code

> Keep this file current as decisions are made. Next.js-specific agent notes live in `AGENTS.md`:
> the app runs on vinext, so check vinext's compatibility notes (node_modules/vinext/README.md) as well as
> `node_modules/next/dist/docs/` before using a Next.js API.

## What we are building

Tiffin Picks (tiffinpicks.ca; tiffinpicks.com redirects) is a marketplace where students and other
customers in Metro Vancouver and the Fraser Valley compare and order Indian tiffin and catering from
local kitchens. We are a marketplace, not a food provider: **we do not cook and we do not deliver.**
Vendors deliver their own orders. Students first, then professionals, families and event hosts.

Three surfaces, one backend: customer app (mobile-first PWA), vendor portal, admin console.

## Phases

- **Phase 1 (done; accepted by the founder 2026-12-21):** landing page, customer waitlist, kitchen interest form, `/demo` with sample
  kitchens, admin demand dashboard with CSV export, legal placeholder pages, SEO, analytics, CI.
- **Phase 2 (current):** MVP marketplace, approved 2026-12-21. Plan, decisions and milestones in
  `docs/phase-2/plan.md`; build it milestone by milestone. Commission: default 15% in `platform_settings`,
  overridable per kitchen by admins. Payout schedule per kitchen. Stripe test mode only.

## Rules of the model (never change without asking the founder)

- Vendors deliver. No driver app, no live GPS tracking.
- Only admin-approved vendors with valid permits go live. Show "permit checked" / "Verified" only when
  an admin has reviewed that vendor's documents. Never claim vendors are "food-safety inspected".
- Payments via Stripe Connect, **test mode only** until the founder says otherwise. Commission rate lives
  in the database, never hard-coded. Refunds for vendor failures come off that vendor's next payout.
- Tiffin Picks is the platform that brings customers and kitchens together (founder, 2026-12-22). Kitchens are
  accountable for everything they control: food and its safety, permits, allergens, listings, delivery, customer
  service, privacy of customer details and their own taxes, and for refunds, chargebacks, dispute fees and
  negative balances they cause. New-kitchen protections (reserve, new-kitchen period, first-payout delay, daily
  order limit) have platform defaults and per-kitchen overrides in admin (`vendor_terms()`).
- A problem with a meal is between the customer and the kitchen, under the kitchen's own policy (founder,
  2026-12-22). The kitchen answers each one: a refund (our commission share is refunded with it) or no refund with a
  note. Tiffin Picks doesn't decide or pay problem refunds. A kitchen gets no payout while a problem is unanswered.
- Commission by who found the customer (founder, 2026-12-25: "Yes, start with 15% then 10% and 5%"; "$5 welcome credit
  for kitchen customers"). A customer Tiffin Picks found: the default commission (15%) for their first
  `found_intro_months` (2) months with that kitchen, then `found_later_commission_bps` (10%). A kitchen's own customer
  (joined through the kitchen's link, remembered `kitchen_link_days`, 30): `own_customer_commission_bps` (5%). Counted
  once per customer and kitchen, first come counts; a kitchen may say "I already knew this customer" within
  `own_claim_days` (14) and the customer confirms. Own customers get `own_welcome_credit_cents` ($5) instead of the
  welcome credit and no thank-you credits; everyone can earn the referral credit. Kitchens never upload customer lists.
  Kitchens are paid weekly in advance on Mondays for that week's meals; cancelling takes effect after the paid week.
  All numbers are settings on `/admin/terms`; orders keep the rate they were placed with.
- Kitchens not on Tiffin Picks yet may be shown (founder, 2026-12-31: "We will show kitchens but show not on-boarded
  yet. And give option on screen for customer to ask the kitchen to onboard"), always labelled "Not on Tiffin Picks
  yet", only where they say they deliver, with their own website's details: never an Order button, photos, "permit
  checked" or "verified". They are not listed vendors and nobody orders them through us.
- Not in the MVP: unverified vendors, cash on delivery, in-app chat, native apps. Loyalty was on this list; the founder
  approved Tiffin Picks credit on 2026-12-23 ("yes build all"): credits come off the food and out of our commission
  only, so kitchens always earn the same, and are used only where our commission covers them.

## Stack

- Next.js 16 App Router APIs on vinext, TypeScript `strict`, Tailwind CSS 4. UI primitives live in
  `src/components/ui/`, written in the shadcn/ui style (the shadcn registry is not reachable from the build
  environment). Add Radix primitives only when a native element cannot do the job accessibly.
- Supabase (Canada Central region): Postgres, Auth, RLS, Storage. Schema changes **only** via
  migrations in `supabase/migrations` — never by hand in the dashboard.
- Zod for all server-side validation. Vitest (unit + RLS tests), Playwright (E2E).
- ESLint + Prettier. GitHub Actions on every PR: lint, type-check, unit tests, RLS tests, E2E.
- Hosting: Cloudflare Workers via vinext (Cloudflare's Vite-based Next.js implementation). `next` is a
  dev dependency for types only; `vite build` produces the Worker. Deployed by Workers Builds from `main`
  (`pnpm run deploy`). Worker config lives in `cloudflare.config.ts` (not Wrangler).
- vinext caveats: reference `NEXT_PUBLIC_*` vars literally (`process.env.NEXT_PUBLIC_X`) so they are
  inlined; read the client IP from `cf-connecting-ip`; Cache Components/PPR are not used.

## Commands

```bash
pnpm dev                      # app on http://127.0.0.1:3000 (Vite + workerd)
pnpm build && pnpm start      # production Worker build, previewed locally in workerd
pnpm lint && pnpm format:check
pnpm typecheck                # next typegen + tsc
pnpm test                     # Vitest unit tests (src/**/*.test.ts)
pnpm test:db                  # RLS tests (supabase/tests) against local Supabase
pnpm test:e2e                 # Playwright, mobile + desktop, axe checks
pnpm exec supabase start      # local stack (needs Docker)
pnpm db:reset                 # re-apply migrations + sample seed
pnpm db:types                 # regenerate src/lib/database.types.ts (commit with migrations)
pnpm exec supabase migration new <name>
```

## Architecture (Phase 1)

- `src/app/(marketing)/`: landing, `/vendors` (kitchens), `/privacy`, `/terms`. `src/app/admin/`: dashboard,
  login, CSV export routes. `src/app/auth/confirm`: magic-link callback. `src/proxy.ts`: refreshes the
  auth session on every page when an auth cookie is present (visitors without one skip the call), so people stay
  signed in. Sign-in emails carry a link and a code; the login forms then ask for the code
  (`verifyEmailCode`, `src/server/actions/email-code.ts`, `verifyOtp` type `email`), so a code read on a phone works on
  a laptop. The hosted Supabase "Magic Link" email template must include `{{ .Token }}`.
- `src/app/(marketing)/tiffin/`: `/tiffin` lists every service city; `/tiffin/<city>` (one per city in
  `CITIES`, in the sitemap) is a search landing page with the waitlist form, city pre-selected. City pages are
  indexed, so they never show sample kitchens; they link to the demo instead.
- `src/app/(marketing)/demo/`: what customers and kitchen owners will see, built from made-up kitchens in
  `src/lib/demo/` (no database). Demo pages are `noindex`, every page shows a "made up" notice, and sample
  kitchens are never labelled "permit checked".
  `/demo/compare` puts 2–3 kitchens side by side; the Compare buttons and bottom tray keep picks in
  `localStorage` only, and the page has its own checkbox picker so it works without JavaScript. Sample kitchens
  show sample pictures (`lib/demo/photos.ts`, `public/images/samples/`, founder 2026-12-24: made with Stable Diffusion
  XL, never anyone's real photos, captioned "Sample picture"): a lead picture that suits the cuisine, picked by the
  kitchen's name so a row doesn't repeat, plus 2 or 3 more on its page; vegetarian-only kitchens never show meat or fish.
  Real kitchens without photos still get `ThaliArt` (an SVG built from the menu).
  A sample kitchen's plans go through a sample checkout (founder, 2026-12-24: "select and then pay and then sample
  receipt", `/demo/kitchens/<slug>/order?plan=trial|0|1&step=paid|accepted`, `lib/demo/order.ts`): Plan, Pay, Accepted
  (`Stepper`); pick the first meal day, see the price with a sample delivery fee, "Pay (demo)", then "Waiting for the
  kitchen to accept the order" with the printer (`ReceiptSection sample`) and the payment email, then "See the kitchen
  accept it (demo)" for the confirmation email with the receipt; the emails come from `lib/marketplace/order-email.ts`,
  so the demo always matches the real thing. It never asks for a card, address or phone,
  and nothing is stored, charged or emailed.
  Nobody logged in is asked to sign up (founder, 2026-12-24): every "Sign up" prompt inside a page goes through
  `SignedInSwitch` (`components/account/signed-in-switch.tsx`), which shows logged-in people something else (on a sample
  kitchen, a link to real kitchens in their city). Use it for any new sign-up prompt.
  Sample kitchens list allergens (`lib/constants/allergens.ts`, Health Canada's priority allergens) as
  "contains" and "may contain"; the "Hide kitchens using" filter hides both. Allergen info always sits next
  to `AllergenNotice` (traces possible, ask the kitchen; wording pending legal review). We do not collect
  customers' allergies: health information is sensitive and not needed before launch.
- "Use my location" (`components/demo/location-button.tsx`) runs only when tapped and matches the position to a
  city in the browser (`lib/constants/city-centres.ts`; cities admins add carry their centre on their `<option>` as
  `data-centre`). The position is never sent to us.
- `src/lib/`: pure, unit-tested code (validation, option lists, cities, campuses, CSV, demand matching).
- `src/server/`: server-only code. `supabase/service.ts` (service role: validated public writes only),
  `supabase/session.ts` (user session, RLS applies), `rate-limit.ts`, `actions/`, `admin/`.
- Public form flow: Zod validation, then honeypot, then rate limit (`hit_rate_limit` RPC), then service-role
  insert. `anon` has no table privileges at all.
  **Sign up, no waitlist** (founder, 2026-12-24: "I'm not liking this waitlist idea ... just sign up. And then as the
  kitchens join, they will see it", `20270212000000_open_sign_up`). The sign-up box (`SignUp`,
  `components/forms/sign-up.tsx`, on the home page `#join`, city pages and `/signup`) has two choices (founder,
  2026-12-24, `SignUpChoice`): **"New here? Sign up"** asks the email and the details on one screen (city, campus, diets,
  email consent as its own tick, a friend's invite code; `CustomerDetailsFields`), `startSignUp` checks them and emails
  the code, and `finishSignUp` checks the code, then saves the details (service role, the verified account's email) and
  opens `/kitchens?city=`; an email that already has details keeps them and lands on `?registered=1` ("You were already
  registered"). **"Already signed up? Log in"** asks only the email (`sendCustomerMagicLink` with `mode=login`:
  `shouldCreateUser` false, an unknown email is told to sign up) and lands on `/kitchens?city=&back=1` ("Welcome back").
  **Continue with Google** (founder asked for Google login): `GoogleSignIn` (`components/account/google-button.tsx`) above
  the sign-up box and on `/account/login`; `startGoogleSignIn` (`server/actions/account-auth.ts`) sends the browser to
  Google through Supabase, which returns to `/auth/confirm` with a code; a new customer lands on
  `/account/welcome?login=google` to pick a city, an existing one goes to their kitchens. The button shows only while
  Google is switched on in Supabase (`googleSignInOn()` reads Supabase's public auth settings, kept 5 minutes), so it
  appears by itself once the founder sets it up: a free OAuth client in Google Cloud (redirect URI
  `https://<project ref>.supabase.co/auth/v1/callback`), its ID and secret pasted into Supabase (Authentication, Sign In
  / Providers, Google; that is auth configuration, not schema, so not a migration). Customers only; kitchens and admins
  keep email codes. The CSP `form-action` allows the Supabase origin and accounts.google.com for this redirect.
  **Our own address** (founder, 2026-12-24: Google's screen and email named "...supabase.co", which "looks fishy"):
  with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set (Worker secrets, declared in `cloudflare.config.ts` once set),
  `startGoogleSignIn` goes to Google directly with state, a nonce and PKCE (`lib/auth/google-oauth.ts`, a 10-minute
  `tp_google_signin` cookie on the callback path), Google returns to `https://tiffinpicks.ca/auth/google/callback`
  (must be an authorized redirect URI on the Google client), and the server swaps the code for Google's ID token and
  calls Supabase `signInWithIdToken` with the raw nonce. Without them it falls back to the Supabase redirect.
  Logins stay saved: the Supabase session cookie lasts 400 days and `src/proxy.ts` refreshes it. Asking again inside
  Supabase's resend interval (a minute on the hosted project) shows the code box, not an error, since the code already
  sent still works (`isResendTooSoon()`). The email box is
  never swapped out by streaming (that lost what was typed): a signed-in note streams in before it and hides it with
  CSS (`peer-data-[signed-in]:hidden`). `/account/welcome` (`?city=` pre-selects, `?edit=1` to change later,
  `CustomerWaitlistForm`, `joinCustomerWaitlist`: signed-in only, the account's email, never a typed one; service role
  may update only city, campus, diets and consent, `20270205000000`) is where the email's link lands and where details
  are changed; it redirects to
  `/kitchens?city=`. The row still lives in `waitlist_students` (the customer's profile); people who joined the old
  waitlist sign in with the same email and are already set up. Header: "Sign up" for visitors, "My account" once signed
  in (`HeaderAction`, in Suspense). Customer pages never say "waitlist" (the capacity waitlist for a full kitchen is a
  different thing and stays).
- Commission and payouts (`/admin/terms`): defaults in `platform_settings` (one row; 15% weekly on Monday to
  start), per-kitchen overrides on `vendors` (null = default). `vendor_terms(id)` returns the terms in force.
  Rates are basis points (`src/lib/marketplace/terms.ts`). A trigger keeps status and terms admin-only even
  if kitchens later get update rights on their own row. Orders must copy the rate at checkout.
  Order rules (`20270129000000_order_rules`, same page): `change_cutoff_hours`, `catering_min_days_ahead`,
  `default_catering_cancel_hours`, `leaving_notice_days`, changed by admins (`updateOrderRules`, audited). Pages show
  them through `order_rules()` (anyone can call; `orderRules()` in `src/server/kitchens.ts`, `hoursLabel()`); never
  hard-code these numbers in copy.
- Kitchen portal (`/kitchen`, magic-link sign-in at `/kitchen/login`, accounts created on first use): create the
  kitchen (`create_my_kitchen()` makes the account a vendor), upload the health permit and FOODSAFE certificate
  (server action checks the real file type, then stores it in the private `vendor-documents` bucket under
  `<vendor_id>/`), accept the DRAFT agreement (`lib/legal/vendor-agreement.ts`), `submit_my_kitchen()`.
  Admins review at `/admin/kitchens/<id>`: documents through 5-minute signed URLs, then `review_kitchen()`,
  which approves only with an accepted unexpired permit and FOODSAFE and records the permit check.
  `vendor_is_live()` also needs Stripe payouts enabled. Local Supabase and CI must run `storage-api`.
  Sign-up is a wizard (founder, 2026-12-22): while a kitchen is draft, rejected or submitted, `/kitchen` shows one step
  at a time (`?step=details|documents|terms|review|payouts`, Back and Next links, `Stepper` on top; Get paid opens once
  sent). Terms are read one short part at a time with "I agree" and Back (`TermsWalkthrough`): the kitchen's own money
  terms and new-kitchen protections from `vendor_terms()`, then each agreement section; the last "I agree" calls
  `accept_vendor_agreement()`, which stores a copy of the terms in force (`vendors.agreement_terms`,
  `20270131000000_kitchen_terms_and_test_onboarding`). If an admin later changes that kitchen's terms, the copy no
  longer matches (`my_terms_accepted()` is false): `vendor_is_listed()` is false (orders already placed carry on) and the
  portal asks the owner to read and agree again. Test kitchens skip the permit upload: `submit_my_kitchen()` and
  `review_kitchen()` need no documents for them, and `vendor_is_live()` needs no permit check (they never show
  "permit checked"). Phone boxes (`PhoneInput`) format as typed and stop at 10 digits.
- Stripe Connect, configuration locked with Stripe (2026-12-22): Accounts v2 `recipient`, Express dashboard,
  `fees_collector` and `losses_collector` = application, **destination charges** (PaymentIntent on the platform,
  `transfer_data.destination`, `application_fee_amount`, never `on_behalf_of`; refunds with `reverse_transfer`),
  **embedded onboarding** (Connect.js `account-onboarding` + `notification-banner`). Official `stripe` SDK with
  the fetch client, API version pinned in `lib/stripe/account.ts` (`STRIPE_API_VERSION`); sandbox keys only
  (`sk_test_`/`rk_test_`, `pk_test_`), anything else is refused. Kitchen payouts are set to **manual** at account
  creation: our own payout job (milestone 6) pays each kitchen on its schedule and applies its protections.
  The portal calls it "bank details" (founder: no technical words); if the form can't load, only our own
  message and Try again show, never Stripe's error boxes. Before the form opens the owner picks "Just me" or "A registered company"
  (`identity.entity_type` individual / company on account creation, default individual, so home kitchens don't get
  Stripe's company questions) and sees a list of what to have ready; above the form, a tip on "Incomplete" parts. The form asks only `currently_due` fields (founder: no ID photo up front unless Stripe needs it now). `payouts_enabled` = `stripe_transfers` active; `stripe_details_due` sends the owner back through onboarding.
  Webhooks: `/api/stripe/webhook` (snapshot events, platform and connected accounts) and
  `/api/stripe/thin-webhook` (thin v2 events); both verify against any configured secret, fail closed without
  one, store each event once in `stripe_events` and return 500 so Stripe retries a failed handler.
  The founder set the sandbox keys in Cloudflare on 2026-12-22: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
  (platform snapshot events), `STRIPE_CONNECT_WEBHOOK_SECRET` (connected accounts, `payout.failed`) and
  `STRIPE_THIN_WEBHOOK_SECRET` (thin `v2.core.account` events, "Your account" scope) are declared Worker secrets in
  `cloudflare.config.ts`; `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is a Workers Builds build variable.
- Menus, plans and delivery (milestone 2, `/kitchen/menu`, `/kitchen/plans`, `/kitchen/delivery`): dishes
  (`menu_items`, diets and Health Canada allergens as "contains" / "may contain", never both), the dishes served
  on each date (`vendor_menu_days`), plans as prepaid packs of meals (`plans`, trial / weekly / monthly, price in
  cents for the whole plan), delivery cities (`vendor_zones`), days and windows in Vancouver time
  (`vendor_delivery_days`, at least 30 minutes), closed dates, and the kitchen's own delivery fee, minimum and
  daily capacity on `vendors`. Owners write their own rows through RLS (`owns_vendor()`); dishes and plans are
  soft-deleted. Admins read them (`/admin/kitchens/<id>`). Customers see it only through the browse functions
  below. Validation in `lib/validation/menu.ts`, mirrored by database checks
  (`is_allergen()`, `is_dish_diet()`).
- Meal styles (founder, 2026-12-24: "I don't want to just stick with Indian theme ... balanced meals, protein-based
  meals, traditional Indian lunches", `20270213000000_meal_styles`): each plan has `styles` (`indian`, `balanced`,
  `high_protein`; `lib/constants/meal-styles.ts`) and an optional `protein_grams` per meal, set by the kitchen on
  `/kitchen/plans`. Both are the kitchen's own description, like allergens: we never present "High protein" as a checked
  nutrition claim, and grams always read "the kitchen's estimate". `live_kitchens()` returns the styles of a kitchen's
  active plans (browse filter `?style=`, any of them; cards show them); `live_kitchen()` returns them per plan. The home
  page's "What do you feel like?" chips link to `/kitchens?style=`, `?diet=` and `?trial=1`.
- Plan templates (founder, 2026-12-23, `20270206000000_plan_templates`): ready-made plans so kitchens have less to set
  up. The founder adds, changes and hides them at `/admin/plan-templates` (`save_plan_template()`,
  `set_plan_template_active()`, admin, audited; starting set of 8: single tiffin, 1-week trial, weekly 5 or 6, 2 weeks,
  4 weeks 5 or 6, 4 weeks non-veg). Signed-in users read active ones (RLS). On `/kitchen/plans` a kitchen picks one
  (`?template=<id>`) and it fills in "Add a plan"; the kitchen adds its price and may change anything, or picks "Make
  your own". The saved plan is the kitchen's own row in `plans`, so changing a template never changes it.
- Browse (milestone 3, `/kitchens`, `/kitchens/<slug>`, `/kitchens/compare`): customers see **listed** kitchens
  only: `vendor_is_listed()` = live (`vendor_is_live()`) plus at least one active plan, dish, delivery city and
  delivery day. They are read through `live_kitchens()` and `live_kitchen(slug)`, security-definer functions
  that return public fields only (never phone, owner, Stripe or documents) and are the only thing `anon` can
  call; tables stay closed. `src/server/kitchens.ts` calls them with the publishable key and no session. Each
  kitchen gets a fixed `slug` from its name at creation ("compare" is reserved). Listed kitchens show "Permit
  checked" (an admin checked the permit). Filters, sorting and compare live in `lib/marketplace/listing.ts`;
  real and sample compare picks are kept apart in the browser (`CompareToggle scope`). Price is a two-handle range
  (`PriceRange`, `components/kitchens/price-range.tsx`, two native range inputs, so keyboard and no-JavaScript work):
  `?min=` and `?max=` in whole-dollar cents between the cheapest and dearest listed meal (`priceBounds()`,
  `priceParam()`; a handle at its end filters nothing and is dropped). Tiffy's finder sets `max` in whole dollars.
  `/kitchens?asked=tiffy|words` before any kitchen is listed says so and links to sample kitchens with the same city,
  diets and allergens (`FinderEmptyNote`). Public kitchen pages
  render without streaming so a missing kitchen is a real 404 and compare works without JavaScript. `/kitchens`
  is indexed only once a kitchen is listed. City pages link to `/kitchens?city=` when kitchens deliver there,
  otherwise to the demo. Ordering opens in milestone 4; until then the kitchen page offers the waitlist.
- Orders foundation (shared by milestones 4 to 7, `20261231000000_orders_foundation`): `orders` (one paid plan or
  catering quote; plan, prices, commission and delivery details copied at checkout; short `code` like TP-1A2B3C;
  commission on the food subtotal only, not the delivery fee; `tax_cents` is the kitchen's GST, below), `deliveries` (one row per meal with its window copied), `ledger_entries` (every money movement,
  each Stripe object once). Statuses: `order_status`, `delivery_status`. Customers read their own orders,
  kitchens their paid orders and deliveries, admins everything; **no one signed in writes them directly**: each
  milestone adds security-definer functions or validated server code for its changes.
  `platform_settings.change_cutoff_hours` (12) closes changes and skips before a window. Local seed has SAMPLE
  orders TP-SAMPLE1 (active) and TP-SAMPLE2 (awaiting the kitchen) for `sample-customer-1@example.invalid`.
- Sign-in pages (`/account/login`, `/kitchen/login`) say "Welcome back" in `SplitSignIn`
  (`components/account/split-sign-in.tsx`): on computers the form sits beside a food illustration (captioned, loaded
  through `<picture media>` so phones never fetch it); phones show only the form. Admin sign-in stays plain.
- Customer accounts (milestone 4): magic-link sign-in at `/account/login` (accounts created on first use; `next`
  limited to `/account` and `/kitchens` pages by `safeAccountNext`), My orders at `/account` and
  `/account/orders/<id>`, read through `my_orders()` / `my_order(id)` (own paid orders only, with the kitchen's
  name, address and phone). Emails the site sends itself go through `src/server/email.ts` (`sendEmail`, Resend,
  from hello@tiffinpicks.ca, an idempotency key per email); without `RESEND_API_KEY` they are skipped and logged
  without addresses.
- Checkout (milestone 4): kitchen pages show "Order" per plan once Stripe is set up on the deployment
  (`stripeReady()`), leading to `/kitchens/<slug>/order?plan=<id>` (sign-in required). `checkout_preview()` shows
  the price and first meal days. `placeOrder` (server action) calls `place_order()`, which prices the order in the
  database (plan price, the kitchen's delivery fee per meal, commission on the food only at the rate in force)
  and schedules each meal on delivery days that are open, past the change cutoff, under the daily capacity and,
  for new kitchens, the daily order limit (`schedule_meals()`, `meals_booked()`); unpaid checkouts hold their
  slots for `platform_settings.checkout_hold_minutes` (35). Then a Stripe Checkout Session
  (`lib/stripe/checkout.ts`: destination charge, commission as `application_fee_amount`, metadata `order_id`,
  expires after 31 minutes, idempotency key `checkout-<order id>`). The webhook (`server/stripe/orders.ts`)
  marks it paid (`mark_order_paid()`: awaiting the kitchen, charge and commission in the ledger, confirmation
  email once), cancels expired checkouts (`cancel_unpaid_order()`), and records refunds, commission refunds and
  chargebacks (`record_refund()`, `record_dispute()`), each Stripe object once. The kitchen's owner is emailed each
  new paid order (`sendKitchenNewOrder`, key `kitchen-new-order/<id>`); both emails say the order is between the
  customer and the kitchen. **Chargebacks are the kitchen's** (founder, 2026-12-22): `charge.dispute.created` records
  the dispute and emails the kitchen (send proof to hello@ so we can contest); `charge.dispute.closed` with status
  `lost` takes the amount and the bank's fee (`disputeCost()`, from the dispute's balance transactions) back from the
  kitchen's transfers (`takeBack`, key `dispute-<id>`), so it comes off its payouts. The Stripe webhook must send
  `charge.dispute.closed`.
- Order changes (milestone 4, on `/account/orders/<id>`): skip a meal (`skip_my_meal()`, moved to the end of
  the plan), pause (`pause_my_order()`, every changeable meal skipped) and resume from a date
  (`resume_my_order()`, owed meals rescheduled by `top_up_meals()`), and cancel (`cancel_my_order()`). A meal is
  changeable until `change_cutoff_hours` before its window (`meal_changeable()`). Cancelling refunds every meal not
  yet on its way, at the order's price per meal (`cancel_refund_cents()`, founder decision), except that since
  2026-12-25 an accepted plan keeps the meals of the week already paid to the kitchen (step 4 below); the server action
  then refunds on Stripe with `reverse_transfer` and `refund_application_fee` (idempotency key
  `cancel-<order id>`), stores `cancel_refund_id`, and offers "Retry refund" if Stripe failed.
- This week's menu (founder, 2026-12-22): `/account/orders/<id>` shows, under each scheduled meal, the dishes the
  kitchen set for that date and their allergens together (`menuByDate()`, `dayAllergens()` in
  `lib/marketplace/orders.ts`, from the kitchen's public 14-day menu, `live_kitchen()`), next to `AllergenNotice` and
  the Skip button. Days without a menu show nothing extra.
- Receipts (founder, 2026-12-24: "it should print and sent as digital copy via email ... one copy to the kitchen",
  "the print should be actual receipt not the dummy copy"; replaces the animated printer of 2026-12-22): the real
  receipt (`ReceiptDocument`, `components/receipt/`) sits under each order on `/kitchen/orders` ("Receipt"), with "Print
  or save as PDF" (`PrintButton`, `window.print()`; `data-print` makes the receipt the only thing printed, globals.css).
  On `/account/orders/<id>` and the demo's paid step it is `ReceiptSection`: the founder's animated printer
  (`ReceiptPrinter`, framer-motion, founder 2026-12-24: "this one", brought back) prints the real lines on screen, and
  the real `ReceiptDocument` (shown only on paper) is what "Print or save as PDF" prints. It shows from payment on. Dragging the torn-off
  receipt onto "Print or save as PDF" (`data-print-drop`) shrinks it as it nears the button and prints on release
  (founder, 2026-12-24). On paper only the receipt is laid out (everything else `display: none`), so it starts on page
  one; hiding the rest with `visibility` left a blank first page.
  **Emails** (founder, 2026-12-24: the receipt goes out when the kitchen accepts): when paid, the customer gets a short
  "payment received, waiting for <kitchen> to accept" note without the receipt (`paymentReceivedEmail()`); when the
  kitchen accepts, `acceptOrder` sends the confirmation with the receipt as text (`emailOrderAccepted`,
  `orderConfirmedEmail()`, key `order-accepted/<id>`). Both live in `lib/marketplace/order-email.ts` so the demo shows
  the same emails. The kitchen's new-order email still carries its copy when the order is paid. Lines come from
  `lib/marketplace/receipts.ts`: customer = plan food, delivery, credit, total paid, refunds; kitchen = the same plus our
  commission and what it earns. No tip (not part of the model) and a tax line only if an order has tax.
- GST (founder, 2026-12-24: "each kitchen will decide if they want to tax it or not ... they should have that input
  field in the kitchen portal", `20270214000000_kitchen_gst`): a kitchen registered for GST enters its GST number
  (9 digits, RT, 4 digits; `lib/marketplace/gst.ts`) and ticks "Charge GST" at `/kitchen/gst` (`saveGstSettings`; owner
  writes `vendors.gst_number` and `charges_gst` through RLS; charging needs a number). Trigger `orders_apply_gst`
  (after `orders_apply_credit`, triggers fire in name order) adds `platform_settings.gst_rate_bps` (5%) on food plus
  delivery, before any credit, and copies the rate and number onto the order (`tax_rate_bps`, `gst_number`), so later
  changes never touch placed orders. Commission stays on the food only; the GST is part of what the kitchen is paid, and
  the kitchen files and remits it. `checkout_preview()` and the order page show it, Stripe Checkout has a "GST charged
  by <kitchen>" line, receipts show "GST (5%)" and "GST no." (`taxNumber`), and kitchen pages say "5% added at
  checkout". The page never tells a kitchen whether it must register (it points to the CRA). Catering quotes show the
  GST before acceptance (`my_catering_request()` returns `gst_cents` and a `total_cents` with it, at the kitchen's
  current setting, `20270220000000_catering_quote_gst`; credits never apply to catering, so it is what checkout
  charges), and a kitchen that charges GST is told to quote before GST. Not done yet: GST on our own commission (once
  Tiffin Picks registers, past $30,000).
  **For the accountant** (founder hasn't confirmed): GST on the price before Tiffin Picks credits; whether the platform
  rules for unregistered sellers make us collect GST for kitchens that don't; CRA platform reporting of kitchens' sales.
- Gifts and renewals (milestone 4, `20270106000000_gifts_and_renewals`): at checkout a customer can mark the
  order a gift (`is_gift`, `gift_from`, optional `gift_email` and `gift_message`); the delivery details are the
  recipient's and the order stays the buyer's. Once paid, the recipient gets one email (`sendGiftNotice`,
  `gift_notified_at`). The `renewal-reminders` job emails customers once per order when an active plan's last
  meal is at most 3 days away (`renewal_reminders_due()`, `renewal_reminded_at`), linking to the same plan when
  it can still be ordered. `place_order()` also refuses cities where ordering is not open (`city_orders_open()`);
  the order form offers open cities only, and kitchen pages show Order buttons only when one of their cities is
  open.
- Problems with a meal (milestone 6, `20270108000000_issues`; kitchens answer since `20270119000000`): on
  `/account/orders/<id>` a customer can report a problem with a meal that went out, up to 7 days later, once per meal
  (`report_issue()`; kind, description, optional photo checked by its bytes and stored in the private `issue-photos`
  bucket under `<customer id>/`). The kitchen's owner is emailed. A meal the kitchen marks failed opens a problem too
  (trigger `deliveries_failed_open_issue`, kind `missing`). Customers, the kitchen and admins read problems; only
  functions write them. **The kitchen answers** at `/kitchen/problems` (`answer_issue()`, owner only): a refund up
  to that meal's price (total / meals, and never more than is left on the order) or no refund with a note. The
  server refunds on Stripe with `reverse_transfer` and `refund_application_fee` (key `issue-<id>`), so our commission
  share goes out with the refund and the rest comes off the kitchen's next payout; the webhook records both in the
  ledger. The customer is emailed the answer (key `issue-answered/<id>`), with their options: talk to the kitchen,
  cancel the rest, or pick another kitchen. While a kitchen has an unanswered problem, `kitchen_payable()` returns
  `payable_cents` 0 (`open_issues` says how many), so no payout is drafted or approved. Admins only read problems
  (`/admin/issues`). They can still take money back from a kitchen or pay it (`src/server/stripe/kitchen-money.ts`
  `takeBack` / `credit`: transfer reversals across its recent transfers, or a transfer; the form carries a one-time
  key), e.g. for a chargeback or dispute fee. Every such movement is recorded by `record_kitchen_money()` (service
  role, once per Stripe object, audited), so **a kitchen's ledger matches its Stripe balance** and the payout run pays
  only what is really there. `dispute` and `dispute_fee` ledger entries are records only.
- Reviews (milestone 6, `20270109000000_reviews`): once a meal of an order was delivered, the customer rates it
  on `/account/orders/<id>` (taste, portion, on time, 1 to 5, optional comment; one review per order, saving again
  updates it; `review_my_order()`). Reviews are public without names, only "a customer in <city>" and the month:
  `kitchen_reviews(slug)` on the kitchen page and `kitchen_ratings()` (averages) on browse cards, both listed
  kitchens and visible reviews only, callable by anon. Kitchens read their own reviews at `/kitchen/reviews`; admins hide one with a
  reason, or show it again, on `/admin/kitchens/<id>` (`set_review_hidden()`, audited).
- Payouts (milestone 6, `20270110000000_payouts`): kitchen payouts are manual on Stripe; we decide them.
  `kitchen_payable(vendor)` (owner, admins, server): **balance** = ledger kinds that move the kitchen's Stripe money
  (charge, application_fee, refund, application_fee_refund, transfer_reversal, adjustment, payout; disputes are
  records only, `lib/marketplace/earnings.ts` `BALANCE_KINDS` mirrors it); **held** = for each paid order, what was
  paid for meals not delivered yet (net per meal x meals not settled; a meal is settled once delivered, or once it
  failed and the kitchen answered its problem; nothing once every meal is settled); **reserve** = `reserve_bps` of the rest while
  the kitchen is new; **payable** = balance - held - reserve, 0 before the first-payout date (first delivered meal +
  `first_payout_delay_days`). The daily `payout-run` job (`prepare_payouts()`) drafts a payout for each kitchen
  with Stripe payouts enabled whose weekday it is and whose last draft or payout is at least 6, 13 or 27 days old
  (weekly, biweekly, monthly). Admins check drafts at `/admin/payouts`: **Approve** (`approve_payout()` returns the
  amount, never more than payable now; the server caps it at the Stripe balance available on the kitchen's account,
  creates the payout there with key `payout-<id>`, then `record_payout()` writes the ledger) or **Skip** with a
  reason. A bank failure (`payout.failed` on the connected account) calls `record_payout_failed()`, which puts
  the amount back on the ledger. Kitchens see `/kitchen/earnings`: payable now, payouts, every ledger entry.
- Admin metrics (milestone 6, `20270111000000_admin_metrics`, `/admin/metrics?days=7|30|90`): totals
  (`admin_metrics(from, to)`: orders, customers, sales, commission, refunded, meals delivered / on time / failed,
  problems), kitchen health (`kitchen_health(from, to)`: per approved kitchen, on-time rate, failures, money taken
  back for refunds it caused, problems, rating) and demand against coverage (`city_coverage()`: waitlist customers,
  listed kitchens delivering there, ordering open, orders in 30 days). Admins only; counts and totals, no personal
  data. "On time" = the kitchen marked it delivered before the window ended (Vancouver time).
- Daily Stripe reconciliation (`20270113000000_stripe_reconciliation`, job `stripe-reconcile`, `/admin/reconciliation`
  "Stripe check"): reads Stripe only, never moves money. Compares each kitchen's Stripe balance (available +
  pending CAD, `balance.retrieve` on its account) with its ledger (`kitchen_ledger_balances()`; up to 1 cent per refund is allowed, because Stripe rounds a refund's
  proportional transfer reversal and commission refund separately), and every
  succeeded platform charge of the last 3 days (leaving out the last hour) that pays a kitchen or names an order
  with our books (`ledger_for_charges()`: the 'charge' ledger entry, and `orders.refunded_cents` against
  `amount_refunded`). Comparisons are pure (`lib/marketplace/reconcile.ts`). Each difference is stored once per day
  in `reconciliation_findings` (service role writes; admins read and mark checked with a note,
  `resolve_reconciliation_finding()`, audited) and logged as `stripe.reconciliation_mismatch` for alerts. Skipped,
  and not recorded, until Stripe is set up.
- Holidays skipped automatically (`20270112000000_holiday_skips`): when a kitchen adds a closed date, a trigger
  (`skip_meals_on_closed_date()`) skips every scheduled meal of an awaiting or active order that day, marks it
  `kitchen_closed`, and adds it back at the end of the plan with `top_up_meals()` (next open day, not closed, under
  capacity). `addClosedDate` then emails each moved customer once (`emailKitchenClosed`, key
  `kitchen-closed/<delivery id>`); the order page shows "Kitchen closed, moved to the end". Reopening a date moves
  nothing back. If the kitchen has no room in the coming weeks, closing still works (`20270115000000`): the meal stays
  skipped and owed (`meals_owed()`, refunded on cancel, added back at the next top-up) and the email says so.
- Scheduled jobs (`20270104000000_scheduled_jobs`, workflow "Scheduled jobs"): `.github/workflows/jobs.yml` calls
  `POST https://tiffinpicks.ca/api/jobs/<name>` with `Authorization: Bearer <JOBS_SECRET>`; the workflow runs in the
  `production` GitHub environment, where the founder keeps `JOBS_SECRET` (until 2026-12-31 it didn't, so every run
  skipped with "JOBS_SECRET is not set") (daily
  `permit-reminders`, `health` every 6 hours, or by hand). The route answers 503 while `JOBS_SECRET` is unset, 401
  for a wrong token (compared in constant time, `lib/jobs/auth.ts`), 404 for an unknown job. `JOBS_SECRET` is a
  declared Worker secret in `cloudflare.config.ts` (set in Cloudflare 2026-12-22; deploys keep only declared
  secrets, so an undeclared one disappears on the next deploy). Local and CI leave it unset (E2E checks the 503;
  `route.test.ts` covers the rest). Jobs live in `src/server/jobs/run.ts` and record
  each run in `job_runs` once per Vancouver day (`start_job_run()` / `finish_job_run()`, service role only;
  admins read). `permit-reminders`: `queue_permit_reminders()` records reminders 30, 14 and 3 days before an
  approved kitchen's checked permit expires (`permit_reminders`, once per kitchen, expiry and step) and returns
  the unsent ones; `run.ts` emails each through `sendEmail` and sets `emailed_at`. `health`:
  `job_health_counts()`, counts only. Results never hold personal data.
- Capacity waitlist (`20270114000000_kitchen_waitlist`): when checkout can't schedule a plan (the kitchen is full),
  the order page offers "Join the waitlist" (`join_kitchen_waitlist(plan)`: signed in, not the owner, refused while
  the plan fits, one open place per kitchen, at most 10) and "Leave the waitlist" (`leave_kitchen_waitlist()`).
  Customers read their own places; no one writes the table directly. Kitchens see only a count on
  `/kitchen/orders` (`kitchen_waitlist_count()`). The daily `waitlist-openings` job (`waitlist_openings()`, server
  only) emails waiting customers once the plan fits again, oldest first, at most 5 per kitchen a day, once per
  place (key `kitchen-waitlist/<id>`, sets `notified_at`); then first come, first served. Ordering from the kitchen
  closes the customer's place (trigger on `orders`, `20270118000000`), so they aren't emailed afterwards.
- Catering (milestone 7, `20270121000000_catering`): a signed-in customer sends a request at `/account/catering/new`
  (`create_catering_request()`: an open city, at least `platform_settings.catering_min_days_ahead` (3) days and at most
  180 days ahead, 10 to 1000 guests, at most 3 open requests). Kitchens switch catering on at `/kitchen/catering`
  (`vendors.offers_catering`); listed kitchens that offer it, deliver to the city and aren't closed that day
  (`catering_kitchen_matches()`) are emailed (key `catering-request/<request>/<kitchen>`) and see it through
  `kitchen_catering_requests()`, which never returns the customer. They quote food price, delivery fee, menu and
  valid-until (`send_catering_quote()`, changeable or withdrawn until accepted; the customer is emailed each version,
  key `catering-quote/<id>/<version>`). The customer compares quotes at `/account/catering/<id>`
  (`my_catering_request()`) and accepts one (`accept_catering_quote()`): an ordinary unpaid order (plan_id null,
  `catering_quote_id` set, `plan_name` "Catering for N guests", 1 meal, one delivery on the event day ending at the
  time asked) with commission on the food only, then the same Stripe Checkout (paid in full, founder decision);
  earlier open checkouts for the request are expired on Stripe and cancelled first. From payment on it is an order
  like any other (kitchen confirms or declines with a full refund, dispatch, problems, reviews, payouts,
  chargebacks). Trigger `orders_catering_follow`: paid books the request and declines the other quotes; a kitchen
  declining reopens the request and brings the other quotes back; cancelling after payment closes it. A catering
  delivery is never skipped, paused or moved (`deliveries_catering_fixed`), and a kitchen can't close a day it has a
  catering booking on. Cancellation (`20270122000000`, founder): each kitchen sets its free-cancellation window
  at `/kitchen/catering` (`vendors.catering_cancel_hours`, 12 hours to 14 days; null means
  `platform_settings.default_catering_cancel_hours`, 24). It is copied onto the quote when sent and onto the order
  (`orders.cancel_cutoff_hours`) when accepted, so later changes never touch a booking. Until then cancelling refunds
  in full; after, `cancel_my_order()` refuses (`order_cancellable()`) and the customer talks to the kitchen. Plan
  orders have no window (null). Admins read requests at `/admin/catering`. Public page:
  `/catering`.
- Kitchens leaving (founder, 2026-12-22, `20270123000000_kitchen_leaving`): at `/kitchen/leave` (linked at the
  bottom of the portal home) the owner picks a last delivery day, at least `platform_settings.leaving_notice_days` (7, founder) and at most 60 days out (`leave_tiffin_picks()`).
  At once: `vendors.leaving_on` is set and `vendor_is_listed()` is false (no new orders, catering requests or
  quotes), sent quotes are withdrawn, waitlist places closed. Every paid open order keeps its meals up to the last
  day; later meals are cancelled (`orders.exit_cancelled_meals`, no longer owed or refunded again on cancel) and
  refunded at the order's price per meal (`exit_refund_cents`); an order with no meal left is cancelled, a paused one
  becomes active. A trigger refuses any meal scheduled or moved past the last day. The server then refunds on Stripe
  (`server/kitchen/leaving.ts`, `reverse_transfer` and `refund_application_fee`, key `kitchen-left-<order>`, stores
  `exit_refund_id`; "Retry refunds" on the page) and emails each customer once (key `kitchen-leaving/<order>`,
  `exit_notified_at`). Customers see a notice on the order page; admins see the day and reason on the kitchen page.
  Payouts carry on. Kitchens ask hello@ to stay or change the day; an admin presses "Undo leaving" on the kitchen page (`admin_cancel_kitchen_leaving()`, `20270124000000`, audited, emails the owner): it is listed again, and meals already refunded stay cancelled.
- Test kitchens (founder, 2026-12-22, `20270125000000_test_kitchens`): admins mark a kitchen as a test kitchen on
  `/admin/kitchens/<id>` (`set_kitchen_test()`, audited; kitchens can't write `vendors.is_test`). It works like any
  kitchen but `live_kitchens()` and `city_coverage()` leave it out (no browse, compare, city pages, sitemap); its page
  works by link only, is `noindex` and says it is a test kitchen instead of "permit checked". `/admin/testing` shows
  what blocks testing (Stripe keys, an open city, a live test kitchen), the admin's two `+kitchen` / `+customer`
  email aliases and the steps. Payments stay in Stripe test mode. Testers (`is_tester()`, `20270127000000`: admins
  and accounts whose email is an admin's email plus a `+tag`) also see test kitchens in browse
  (`live_test_kitchens()`, read with their session by `testKitchensForMe()`). A test kitchen still matches real catering requests
  in its cities, so turn it off (or make it real) before launch.
- City switches (`20270105000000_city_switches`; since `20270212000000` ordering **opens by itself** in a city once a
  listed kitchen, test kitchens included, delivers there, and `orders_open` is only the admin's pause switch, on by
  default; the rest of this paragraph describes the switch): ordering opens one city at a time. `service_cities` has one row
  per service city (kept in step with `CITIES` by a database test), all closed to start; admins switch them at
  `/admin/cities` through `set_city_orders_open()` (audited; no one writes the table directly). Anyone can call
  `open_cities()` and `city_orders_open(city)`; **checkout must call `city_orders_open()` for the delivery city**
  before taking an order. Browse still shows kitchens everywhere and says "Ordering opens soon" where a city is
  not open (`openCities()` in `src/server/kitchens.ts`, helpers in `lib/marketplace/listing.ts`; a failed lookup
  counts as closed). The local seed opens Surrey only (SAMPLE).
  Admins add cities themselves (founder, 2026-12-22, `20270130000000_admin_cities`): "Add a city" on `/admin/cities`
  (`add_service_city(label, region, health_authority)`: admin only, audited, value made from the name, ordering
  closed; no removing, since rows point at it). `service_cities` is the one list: built-in rows (`built_in`, labels,
  neighbourhoods and map centres in `lib/constants/cities.ts`) and added rows (label, region, `fraser`/`vch`). Every
  table that stores a city has a foreign key to it, and `is_service_city()` reads it. The server reads the list with
  `serviceCities()` / `cityOptions()` (`src/server/cities.ts`, anyone can call `service_city_list()`; built-in only
  if the lookup fails) and passes it to forms (`CityOptions cities`); Zod checks only a city value's shape
  (`cityValue()`), so actions check `isServiceCity()`. Added cities get a `/tiffin/<city>` page on first visit and
  are in the sitemap. Adding a city revalidates the whole site. "Use my location" knows an added city once it has a map
  centre (`service_cities.centre_lat`/`centre_lng`, `20270220000100_city_centres`, inside our area): the server looks
  the name up on the BC government's free geocoder when it is added (`lib/geo/bc-geocoder.ts`: a town with the same
  name, not a street; only the city's name is sent), and the list offers "Find on the map" for one without
  (`set_city_centre()`, admin, added cities only, audited).
- **City search** (founder, 2026-12-29, `20270223000000_customer_town`): `src/lib/geo/places.ts` is our place list, 280
  towns and neighbourhoods in Metro Vancouver and the Fraser Valley from GeoNames (CC BY 4.0, saved once; the site never
  loads it from elsewhere; credited in the footer), each mapped by hand to the city it belongs to, or `null` for rural
  areas and First Nations communities that aren't part of a city we list (founder approved the table). Our own city
  list stays the main one. Sign-up and `/account/welcome` have "Town or neighbourhood" (`TownField`, a native datalist)
  that fills the city dropdown as they type; without JavaScript the server does the same (`resolveWhere()`,
  `lib/geo/towns.ts`). The dropdown's "Somewhere else" (`OUTSIDE_CITY`) signs up a town outside our cities with
  `city` null and `waitlist_students.town` set (a city or a town is required). `/kitchens?town=` uses the town's city
  when none is picked, sorts nearest first by each kitchen's base-city centre (`nearestFirst()`, "Nearest to <town>"),
  and for a town outside our cities shows "No kitchen delivers to <town> yet" and no kitchens: never suggest a kitchen
  that doesn't deliver to that person. The admin demand page counts "Towns outside our cities"; `/admin/customers`
  and the CSV show the town. Admins add a city by picking a place from the list (`checkNewCity()`): a neighbourhood of
  a city we serve is refused, and any other name needs "Are you sure?" (after the test city "axu" went live).
- Kitchen prospects (founder, 2026-12-23, `20270202000000_kitchen_prospects`, `/admin/prospects`): tiffin services and
  restaurants with tiffin plans found in public sources, to invite. Admin-only table `kitchen_prospects`: business
  details only, base city and the service cities they say they deliver to (`serves`, checked against
  `is_service_city()`), never street addresses or owners' names; each row keeps its source URL and date checked. The
  first list (29, Metro Vancouver and the Fraser Valley) is a data migration (`20270202000100`). Admins filter by city,
  set status and notes (`set_prospect_status()`, audited). "Check for updates" (founder) reads the provider's own
  website once on the server (`src/server/prospects/fetch-page.ts`: public http(s) hosts only, no social networks or
  delivery apps, 10 s, 1.5 MB) and stores the BC phone numbers, emails and service cities it names
  (`lib/prospects/extract.ts`, `record_prospect_check()`); nothing changes until an admin presses "Use these"
  (`apply_prospect_check()`, audited, adds cities, never removes). Prospects have not joined and nobody checked
  their permits, so the prospect list is **never shown by name** (kitchens from Clever Puffin's list are shown as "Not
  on Tiffin Picks yet", below). The public sees only a count on city pages
  ("We've found N tiffin services that deliver to X", founder: "show just the count"), from `prospect_city_counts()`,
  leaving out declined, do-not-contact, joined and not-a-fit. Email only openly published business addresses (CASL).
  Part 2 (founder, 2026-12-23, `20270203000000_prospect_finder_and_emails`; 11 more in `20270203000100`):
  **Find more** (`server/prospects/find-more.ts`, pure parts in `lib/prospects/discover.ts`) does what we did by hand:
  Brave Search API (`BRAVE_SEARCH_API_KEY`; without it the button says so) for the 3 cities searched longest ago
  (`prospect_searches`), skips directories, social media and free-host SEO pages, opens at most 18 new business
  websites per press and adds those that mention tiffin and BC (`add_found_prospects()`, admin, audited, de-duplicated
  by `website_host` and name, `found_by` = search). Status "Not a tiffin service" (`not_a_fit`) keeps a wrong find
  from coming back. **Email** (`/admin/prospects/<id>/email`): an editable invitation (`lib/prospects/email.ts`) sent
  from hello@ through `sendEmail` with a fixed footer the admin can't remove: who we are, the business mailing address
  (`platform_settings.business_mailing_address`, set on the Prospects page, `set_business_mailing_address()`; sending
  is blocked without it) and an opt-out link `/stop-emails?t=<unsubscribe_token>` (opening it changes nothing, the
  button calls `prospect_unsubscribe()`, anon, sets do_not_contact) plus a `List-Unsubscribe` header. Never emailed:
  do-not-contact, declined, not-a-fit (`prospect_emailable()`). Each email is stored as sent (`prospect_emails`,
  `record_prospect_email()`, audited; not-contacted becomes contacted).
  **Secrets:** `RESEND_API_KEY` was set in Cloudflare by the founder on 2026-12-23 and is declared in
  `cloudflare.config.ts`, so site emails go out. `BRAVE_SEARCH_API_KEY` is not set yet. A declared secret that isn't set fails the deploy, so the founder sets them in Cloudflare
  first, then both get declared in `cloudflare.config.ts` straight away (an undeclared one is dropped by the next
  deploy).
  **Free path** (founder, 2026-12-23: "I can't spend additional money", `20270204000000_add_prospect_by_link`): "Add
  from a link" on the Prospects page. The admin picks a city, opens our search queries in their own browser (Google
  links, `browserSearchLinks()`), and pastes a business's website, Instagram or Facebook link; the server reads the
  website if it may (`readableWebsite()`) for name, phone, email and cities, takes the Instagram handle from the link,
  and adds it (`add_prospect()`, admin, audited, found_by = admin; duplicates by name or website refused). Find more
  stops at `MONTHLY_SEARCH_LIMIT` (400) searches a month, inside Brave's free monthly credit, so it never costs money.
  **Contact filter** (founder, 2026-12-30): "Has email", "Has phone", "Has website", "No contact" beside the city
  filter (`?contact=`, `lib/prospects/contact.ts`); an email or phone counts when saved, found by Check for updates (not
  applied yet) or written in the notes, and Email fills "To" the same way (`contactEmail()`), saying where it came from.
  **Website reading** (founder, 2026-12-30): Check for updates and Add from a link read the home page **and** its
  contact page (`readSite()`: up to 2 same-site links whose address or words say contact or about, else `/contact`;
  `contactPages()`, `mergeFound()`). **Check all websites** (`CheckAllProspects` calls `checkProspectBatch()` again and again, `CHECK_ALL_BATCH` = 6 at a
  time, so one press works through the whole list with a progress line and Stop; the server sets the run's start and
  each batch takes prospects not checked since then, never checked first; skips joined, not-a-fit and do-not-contact;
  each batch logs `check_all_prospects` with counts and failure reasons only) records each check and applies it by
  itself only when it fills a missing phone or email without changing a saved one (`fillsMissingContact()`); anything
  else waits for "Use these". The first list (`20270202000100`) was saved without phones or emails, so this is how they get filled in.
  Supabase's API refuses `update` without `where` (error 21000) though direct test connections allow it: always add
  one, even on the one-row `platform_settings` (`where id`).
- **Not on Tiffin Picks yet** (founder, 2026-12-31: "Do what clever puffin said", `20270224000000_outside_kitchens`):
  kitchens from Clever Puffin's Tiffin Finder (our sister site, `https://cleverpuffin.ca/api/tiffin?list&province=BC`),
  copied once a day by the `outside-kitchens` job (`server/outside/sync.ts`, pure parts in `lib/outside/kitchens.ts`)
  into `outside_kitchens`, keyed by Clever Puffin's own `id` (their `page` isn't unique). Their towns become our cities
  (`citiesFor()`: "Langley" and "North Vancouver" mean both; neighbourhoods through the place list) in `serves`, every
  named town in `towns` (for towns outside our cities). A kitchen gone from the list is hidden (`removed_at`; saves
  stay and show "No longer on the list"), unless more than half vanished at once (a broken list hides nothing).
  Anyone reads public fields through `outside_kitchen_list()` / `outside_kitchen(id)`; the table is admin-only.
  **Where**: `/kitchens` (every branch: kitchens listed, none yet, a town outside our cities) shows `OutsideKitchens`
  for the visitor's city or town, else what they signed up with; while we don't know where they are, every kitchen that
  delivers somewhere we serve, with "Show the ones that deliver to" (a city picker; founder: "I don't see there yet");
  never one that doesn't deliver to the place picked (`deliversHere()`). Everyone sees the cards (name, town, where they deliver, prices, Ask
  and Save); the **phone and website only signed in** (founder, 2026-12-31: "Phone and website need sign in"): signed
  out they are left out of the page and "Sign in to see their phone and website" goes to sign-in and back. They are
  public on the kitchens' own websites and Clever Puffin's list, so this is a sign-up prompt, not a secret: the
  database function still returns them. `/catering` shows the same section (founder, 2027-01-01: "show similar for
  catering kitchens too", `catering` prop), the same rules, worded "ask whether they cater": Clever Puffin's list
  doesn't say which kitchens cater, so we never claim one does. `safeAccountNext` allows `/catering` for the way back.
  The prospects table stays separate and admin-only.
  **One "people waiting" count with Tiffin Finder** (founder, 2026-12-31: "That number should match what we have in
  Tiffin Finder"): Clever Puffin keeps it. We read `https://cleverpuffin.ca/api/tiffin?asked` on the server, kept 60 s
  per Worker (`server/outside/asked.ts`, `lib/outside/asked.ts`); cards show it from `ASKED_PUBLIC_FROM` (1; founder, 2026-12-31: "Just show 1 or 2 people also") person on,
  with the towns ("7 people want to order from them on Tiffin Picks: 6 from Surrey, 1 from Abbotsford"), and
  `/admin/asked` shows every number. "Ask them to join Tiffin Picks" (`AskButton`, client) is sent **by the visitor's
  own browser** (Clever Puffin counts a person once per kitchen across both sites by a scrambled IP address; only the
  origin https://tiffinpicks.ca is allowed; no Content-Type header, no preflight) with the kitchen id and the town
  being looked at ("Surrey, BC"), no sign-in needed; it is remembered in `localStorage`, and signed in it is also noted
  on the account (`noteOutsideAsk()` → `request_outside_kitchen()`). Without JavaScript, or if Clever Puffin can't be
  reached, the form posts to our server as before (sign-in, then `/save?...&ask=1`, which records ours only). The CSP
  `connect-src` allows https://cleverpuffin.ca and the privacy page says what is sent. Tests answer for Clever Puffin
  (`page.route`): never send test votes for real kitchens.
  **Buttons** otherwise post forms (`server/actions/outside-kitchens.ts`), so prefetches and mail scanners never change
  anything: Save (`save_outside_kitchen()`, at most 100). Signed out, they go to sign-in with `next=/save?...`
  (`safeAccountNext` allows `/save`). **`/save?kitchen=<id>`** is the link Clever Puffin uses: unknown keys get "We
  don't know that kitchen"; signed in, opening it saves (and with `&ask=1` asks); signed out, "Sign in to save".
  **My orders** has "Saved kitchens" (`my_saved_kitchens()`) and the price-alert tick box (CASL: unticked, stores
  `PRICE_ALERT_CONSENT`, its version and time in `price_alerts`, `set_price_alerts()`). The daily job emails customers
  who ticked it when a saved kitchen's prices change (`priceChanges()`, one email a customer a day, key
  `price-alert/<day>/<customer>`, our mailing address and a stop link `/stop-price-alerts?t=` plus `List-Unsubscribe`;
  nothing is sent without `business_mailing_address`). Opening the stop link changes nothing; its button calls
  `stop_price_alerts()` (anon). **Admins**: `/admin/asked`, the shared people-waiting count (with towns) and how
  many saved each kitchen here (`outside_kitchen_demand()`), never who; invite them through Prospects. Clever Puffin's terms ask other sites to write
  first; we are their own sister site.
- Finding customers (founder, 2026-12-23, `20270207000000_customer_communities`, `/admin/communities`): groups where
  customers gather (student groups and clubs, Facebook and housing groups, campus pages, community organisations) for
  the founder to contact or post in personally. **Groups only, never individual people** (PIPEDA, BC PIPA, CASL): we
  keep the group's public name and link, nothing about members, and send no email from here. Admin-only table
  `customer_communities` (unique by `link_key`, the link without scheme, www, query or trailing slash), status to
  contact / contacted / posted / said no / not a fit (`set_community_status()`, audited). Free path: per-campus Google
  search links (`communitySearchLinks()`) and "Add a group" (`add_community()`). "Find more groups"
  (`server/communities/find-more.ts`, pure parts in `lib/communities/discover.ts`) searches 3 campuses a press with
  Brave and keeps Facebook groups, Instagram accounts, subreddits and campus-site pages whose title names our
  customers (`communityFromResult()`), without opening them (`add_found_communities()`, `community_searches`). Both
  finders share `MONTHLY_SEARCH_LIMIT` (`searchesLeft()` in `server/search/brave.ts`), so searching stays free.
- Tiffin Picks credit (founder, 2026-12-23, `20270208000000_customer_credits`): a welcome credit
  (`launch_credit_cents`, since `20270212000000` for every customer with no paid order yet, granted by `grant_launch_credit()`
  from checkout, `my_credits()` and `my_credit_for_plan()`) and thank-you credits (`credit_amount_cents` for every
  `credit_every_cents` of food delivered, trigger `deliveries_earn_credit`), each lasting `credit_days`, on plans of at
  least `credit_min_order_cents`. Amounts in `platform_settings`, changed at `/admin/terms` (`set_credit_rules()`,
  audited); public copy reads `credit_rules()` (`creditRules()`, never hard-code them). Trigger `orders_apply_credit`
  (before insert, plan orders only) takes the soonest-expiring usable credit (`usable_credit()`: unexpired, not spent,
  plan at least the minimum, **amount at most our commission**) and sets `orders.credit_id`/`credit_cents`, lowering
  `total_cents` and `commission_cents` by the same amount (`total = subtotal + delivery + tax - credit`), so the kitchen
  still gets total - commission and every refund, payout and reconciliation keeps working on what was paid. A credit
  is spent by one order (`orders_credit_once`); an order never paid or declined gives it back. Stripe Checkout shows
  the food line less the credit (`orderCreditCents()`), receipts add a "Tiffin Picks credit" line, the order page and
  My orders ("Your credits") show it (when a credit isn't used, the order summary says why: `unusedCreditNote()`), and sign-up says what signing up is worth.
- Referrals (founder, 2026-12-24: "yes build referrals with $5", `20270210000000_referrals`): each customer has an
  invite link `/r/<code>` (`my_referrals()` makes the code on first use and returns counts only; "Invite a friend" on
  `/account` with Share and Copy). The link sets the `tp_ref` cookie for 30 days and opens `/signup`; finishing
  sign-up (or its city step) for the first time then calls `record_referral()` (service role; unknown codes, inviting yourself,
  already-referred emails and, since `20270212000000`, accounts over a day old or with a paid order are refused). The
  friend gets the usual welcome credit. When the friend has a meal delivered from a paid
  plan of at least `credit_min_order_cents` (`20270211000000`, founder: a smaller first plan doesn't count but leaves the
  referral open), trigger `deliveries_reward_referral` gives the inviter a `referral` credit (`referral_credit_cents`, $5,
  same minimum order and expiry as other credits), at most `referral_monthly_limit` (5) a Vancouver month, past which
  the referral closes as `over_limit`. Amounts on `/admin/terms` (`set_referral_rules()`, audited), shown through
  `credit_rules()`. `referrals` holds the friend's email and is admin-only; we never email the friend. The code (8 letters and numbers, unique,
  shown on `/account`) can also be typed into sign-up's city step ("Have an invite code from a friend?", `inviteCode`);
  a typed code wins over the cookie. Every offer shows `CREDIT_OFFER_TERMS` (founder, 2026-12-24: we can end the offers
  at any time; credits already given still work until they expire). Ending an offer = setting its amount to $0.
- Commission model, step 1 (`20270221000000_commission_model`): the settings above (`set_commission_model()`, admin,
  audited; form "Commission by who found the customer" on `/admin/terms`). Weekly payouts in advance came in step 4 (below).
  **Kitchen rule book** (founder: "not publicly available, but should have a placeholder in admin so that if somebody
  asks, I can share it with the kitchen"): `/admin/rule-book` shows what a kitchen reads (DRAFT notice, print), and the
  text with `{placeholders}` filled from the settings (`lib/legal/kitchen-rule-book.ts`, `server/rule-book.ts`).
  Saving makes a new version (`kitchen_rule_books`, admin-only, `save_kitchen_rule_book()`). "Share the rule book" on
  `/admin/kitchens/<id>` stores a copy with today's numbers (`kitchen_rule_book_shares`, `share_kitchen_rule_book()`,
  audited) and emails the owner, who reads it at `/kitchen/rule-book` (linked beside "Read your terms"). Never public.
- Commission model, steps 2 and 3 (`20270221000100_kitchen_invite_links`, `20270221000200_commission_by_source`):
  **Kitchen link**: `/kitchen/invite` shows the kitchen's link `/k/<code>` (`vendors.invite_code`, made by
  `my_kitchen_invite_code()`), Share, Copy, a QR code drawn on the server (`components/kitchen/qr-code.tsx`,
  `qrcode-generator`, MIT) to print, the rates in plain words (`describeCommissionModel()`) and counts. `/k/<code>`
  (`kitchen_invite()`, anon) sets the `tp_kitchen` cookie for `kitchen_link_days` and opens the kitchen's page with
  `?via=kitchen` (a note: "<kitchen> invited you to order here"), or `/signup` while it isn't listed. `placeOrder` passes
  the cookie to `note_kitchen_link()` before `place_order()`. **Who found the customer**: `customer_sources`, one row per
  customer and kitchen, decided once: `kitchen` from the link, otherwise `platform` (trigger `orders_record_source` on
  every new order; orders before this step were backfilled as platform). `since` = when it was decided (the intro months
  count from it). Customers, the kitchen's owner and admins read it; only functions write it. **Rates**: trigger
  `orders_apply_commission` (before `orders_apply_credit`) sets `commission_bps`, `commission_cents` and
  `customer_source` on every new order from `commission_for(customer, kitchen)`: platform = the kitchen's rate (its own,
  else the default) during `found_intro_months`, then at most `found_later_commission_bps`; kitchen = at most
  `own_customer_commission_bps`. **Credits**: `usable_credit_for()` (replaces `usable_credit()`) makes a welcome credit
  worth at most `own_welcome_credit_cents` on a kitchen's own customer's order (the credit is spent); food on those orders
  earns no thank-you credits (`deliveries_earn_credit`); referral credits are for everyone. **"I already knew this
  customer"**: on `/kitchen/orders` each order shows "Your customer" or "Found by Tiffin Picks" with its rate; within
  `own_claim_days` of the first order the owner can press the button (`claim_own_customer()`, once, audited; the
  customer is emailed, key `kitchen-claim/<kitchen>/<customer>`), and the customer answers Yes or No on `/account`
  (`my_kitchen_claims()`, `answer_kitchen_claim()`, audited). Yes makes later orders the kitchen's own; placed orders
  keep their rate. Admins see the counts on `/admin/kitchens/<id>`.
- Commission model, step 4 (`20270221000300_weekly_advance_payouts`): **paid in advance**: in `kitchen_payable()` a
  meal of an accepted order stops being held once its week starts (`week_end()`, Monday to Sunday, Vancouver), so the
  Monday payout includes that week's meals; later weeks stay held, and the new-kitchen reserve, first-payout delay and
  "no payout while a problem is unanswered" are unchanged. **Cancelling with notice**: each kitchen picks on
  `/kitchen/delivery` whether a cancelled plan still gets the rest of that week or that week and the next
  (`set_cancel_notice()`, `vendors.cancel_notice_weeks`, null = `platform_settings.default_cancel_notice_weeks`, 1),
  copied onto each plan order at checkout (`orders.cancel_notice_weeks`, trigger `orders_apply_notice`; orders from
  before have none and cancel as before). `cancel_plan(order)` works out what cancelling does: for an accepted plan
  order, meals up to the notice's end stay and the rest (and skipped ones) are cancelled and refunded at once at the
  order's price per meal (`cancel_my_order()` keeps it `active`, sets `cancel_ends_on` and adds them to
  `exit_cancelled_meals` so they are never owed or refunded again); with no meal left in that time, or for an order
  the kitchen hasn't accepted or catering, everything is cancelled and refunded as before. After that the last meals
  can't be skipped, paused or moved and none are added (trigger `deliveries_notice_fixed`), and the kitchen can't close
  their day. The order page previews it ("If you cancel now, your meals up to <day> still come"), and
  `/kitchen/orders` shows "Cancelled by the customer: last meal <day>".
- Kitchen contracts (founder, 2026-12-23, `20270209000000_kitchen_contracts`): at `/admin/kitchens/<id>/contract` an
  admin starts a kitchen's contract from the standard DRAFT agreement and that kitchen's terms (`contractDraft()`,
  `lib/legal/kitchen-contract.ts`), edits the text (`save_kitchen_contract()`, drafts only, one draft or sent contract per
  kitchen), and sends it (`send_kitchen_contract()`; the owner is emailed, key `kitchen-contract/<id>`). Sent text never
  changes: withdraw it (`withdraw_kitchen_contract()`) and write a new version. The owner reads it at `/kitchen/contract`
  (notice on the portal home) and signs by typing their name and ticking (`sign_kitchen_contract()`); signed copies stay
  there and in admin. All audited; nobody writes the table directly; owners never see drafts. Every copy shows
  `CONTRACT_DRAFT_NOTICE` until a BC lawyer reviews the agreement. Signing doesn't change listing (the agreement
  accepted at sign-up still does).
- Reliability: CI's "Secret scan" job runs a pinned, checksum-verified gitleaks over every commit and fails on a
  leaked key (add a `.gitleaks.toml` allowlist entry, with a comment saying why, only for sample values that are
  not secrets). Dependabot (`.github/dependabot.yml`) opens npm updates weekly and GitHub Actions updates monthly,
  minor and patch grouped.
- Error logs: use `logError(event, fields)` from `src/lib/log.ts`, never bare `console.error`. It writes one JSON
  line (`{"level":"error","event":...}`) that Workers Logs can filter and Workers Issues picks up. Pass ids and
  error codes only; values under personal keys (email, phone, address, contact, token, ip…) are dropped and
  emails or phone numbers in text are masked.
- Performance budgets (`tests/performance/vitals.spec.ts`, Playwright project `performance`, part of
  `pnpm test:e2e`): `/`, `/kitchens` and the SAMPLE Surrey kitchen page on a Pixel 7 with slow 4G and a 4x slower
  CPU, measured on the built Worker: LCP ≤ 2.5 s, CLS ≤ 0.1, total blocking time ≤ 400 ms, JavaScript ≤ 800 KB.
  Tighten budgets as the site gets faster; never loosen one to make a change pass without the founder.
- Kitchen orders (milestone 5, `20270107000000_kitchen_orders`, `/kitchen/orders`): new paid orders
  (`awaiting_kitchen`) with what the kitchen earns (total less `commission_cents`), then active, paused and past
  orders, and how full the next 14 days are (meals against `vendors.daily_capacity`, orders against the new-kitchen
  daily limit from `vendor_terms()`; checkout's `schedule_meals()` enforces both). `accept_order()` → `active` (approved
  kitchens only). `decline_order(reason)` → `declined`, scheduled meals `cancelled`, `decline_refund_status`
  `pending` (or `not_needed` without a Stripe payment); declining again changes nothing. The server then refunds in
  full (`server/kitchen/decline-refund.ts`: `reverse_transfer`, `refund_application_fee`, idempotency key
  `decline-<orderId>`, an already-refunded charge is recorded rather than refunded) and records it with
  `record_decline_refund()` (service role) → `requested`. A pending refund can be retried from the past orders list;
  the ledger entry comes from Stripe's `charge.refunded` webhook, never from here.
- Prep sheet and delivery list (`/kitchen/prep`, default tomorrow; `/kitchen/deliveries`, default today; Vancouver
  dates, `?date=`): meals per plan with the day's `vendor_menu_days` dishes, printable (`print:hidden` on the portal
  chrome); drop-offs of accepted orders grouped by city with a `tel:` link and a Google Maps search link (no API
  key, no tracking). Meals for the same address (shared houses, roommates; matched ignoring case, spacing and
  punctuation, units kept apart) sit together as one stop (`sameAddressStops()`); the summary counts stops. Prices
  do not change for shared addresses (each kitchen sets its own delivery fee). Dispatch, on the day or after only, for active orders: `dispatch_delivery(courier, eta_from,
eta_to)` (Vancouver times; defaults to the delivery window), `mark_delivered(photo_path)` and
  `mark_delivery_failed(reason)`; the last open meal completes the order. Drop-off photos: private bucket
  `delivery-photos` under `<vendor_id>/`, real image type checked on the server, read through 5-minute signed URLs;
  the owner, admins and that order's customer can read an attached photo. Every change is audited in `audit_log`.
  The customer is emailed (`server/kitchen/customer-emails.ts`, through `sendEmail`) when an order is declined and when a meal goes out.
- **Delete my account** (founder, 2026-12-24, `20270216000000_delete_my_account`): `/account/delete` (linked at the
  bottom of My orders). `delete_my_account()` refuses while a plan is awaiting the kitchen, active or paused, and for
  kitchen owners and admins (they email hello@); otherwise it wipes the customer's name, phone, address, notes and gift
  details on their orders (orders stay for tax records and payouts), deletes their `waitlist_students` row and referrals
  naming their email, closes open catering requests, clears problem photos (returned for the server to remove from
  Storage) and audits it without personal data. `deleteMyAccount` then deletes the login (credits, referral code and
  waitlist places cascade; orders, problems, reviews and catering requests keep a null `customer_id`), emails a goodbye
  and signs out. Code that emails a customer must skip a null `customer_id`.
- **Tiffy**, our AI helper (founder, 2026-12-24: "yes build what all you suggested", "Tiffy is good",
  `20270218000000_tiffy`). Cloudflare Workers AI, one model (`TIFFY_MODEL` in `server/tiffy/ask.ts`,
  mistral-small-3.1, reads photos, zero data retention). **It must never cost money** (founder: "I can't spend
  additional money"): Workers AI is free for 10,000 neurons a UTC day, and every call goes through `askTiffy()`, which
  books an estimate with `tiffy_start()` (refused when Tiffy is off or the day's total would pass
  `platform_settings.tiffy_daily_neurons`, default 6,000, at most 9,500) and corrects it with `tiffy_finish()`.
  Admins switch it off or change the limit and see use per feature at `/admin/tiffy` (`set_tiffy_settings()`,
  audited). The `AI` binding is added in `cloudflare.config.ts` only on Workers Builds (`WORKERS_CI=1`): it has no
  local simulation, so locally and in CI Tiffy says it "isn't available" and every page still works. **Never send
  customers' details** (names, emails, phones, addresses) to it. What it does now, all on `/kitchen/menu` and the
  portal: reads a photo of a kitchen's menu (`readMenuPhoto`, shrunk in the browser, not stored, 8 a kitchen a day) or
  a description in any language (`describeDishes`, Punjabi, Hindi, Gujarati, Urdu, English; 20 a day) into draft
  dishes in clear English (`lib/tiffy/menu.ts`). **Allergens are suggestions**: words in the dish itself add more
  (`wordAllergens()`), only veg or non-veg is ever suggested, and each draft is added only after the owner ticks "I
  checked this dish" (checked on the server). "Read this page in ਪੰਜਾਬੀ / हिन्दी / ગુજરાતી" (`TranslateBar`,
  `translatePage`) translates kitchen pages, never ones with customers' details or the agreement (`translatable()`),
  cached per text in `tiffy_translations` (server only), 30 new pages a day; the English page is what counts.
  **"What should I eat?"** (home page, under "What do you feel like?", `MealFinder`, `findMeals`): free words become our
  own browse filters (`lib/tiffy/finder.ts`: Tiffy only picks values from our lists, so results are our listings and
  nothing is made up); when Tiffy is off, busy or asked too often, `wordsFinder()` matches the same words (and campus
  names) so the box always works; `/kitchens?asked=tiffy|words|none` says the filters came from their words. Emails
  and phone numbers are removed before anything is sent. **Review summaries**: the daily `review-summaries` job writes
  one line per kitchen with at least 3 visible written reviews into `kitchen_review_summaries` (server only, read
  through `kitchen_review_summary(slug)`, listed kitchens only; `20270219000000`), shown on the kitchen page as "Summary
  by Tiffy"; hiding or editing a review drops it at once (trigger), and `cleanSummary()` refuses any sentence about
  safety, hygiene, health, allergies or permits. **Admin**: "Draft a personal opening with Tiffy" on
  `/admin/prospects/<id>/email` writes only the first paragraph from the business's public details; what we promise
  stays our fixed words (`cleanOpening()`).
- Customers (founder, 2026-12-23: "why can't I see customers?", `/admin/customers`): everyone who signed up (and the
  old waitlist), newest first (200 shown), filter by city, with email consent shown; read through RLS like the CSV export.
- Admin flow: `requireAdmin()` decides what to render. Reads go through RLS (`is_admin()`). Exports are
  logged in `audit_log`.

## Conventions

- Wording: the site speaks to **customers** ("made for students, open to everyone") and **kitchens**. The
  database tables keep their first names, `waitlist_students` (all customers) and `waitlist_vendors`.
- Forms stay short: ask only what is needed now. Customers: email and city (diets optional, any number). Kitchens: name, phone,
  email, city, permit status. Cities come from `serviceCities()` (built-in cities in
  `src/lib/constants/cities.ts` plus those admins add); never list cities from the constant in a form.
- Mobile-first: design and test at 360px wide first. WCAG 2.1 AA basics on every page.
- SEO (founder, 2026-12-24: "find it yourself"): `htmlLimitedBots: /.*/` in next.config so titles, descriptions and
  canonical links are in the `<head>` for every crawler (Googlebot otherwise got them streamed into the body on dynamic
  pages); `src/app/favicon.ico` (made from `icon.svg`); robots.txt keeps accounts, the kitchen portal (`/kitchen$`,
  `/kitchen/`, never `/kitchens`), `/api/`, `/r/`, `/save`, `/stop-emails` and `/stop-price-alerts` out. `pages.spec.ts` checks the head as Googlebot.
  Private photos open through Supabase signed URLs, so the CSP's `img-src` includes the Supabase origin.
- Look and feel (design pass, 2026-12-22): white pages, one brand green (`brand`), turmeric only in the logo and
  notices, tiffin steel (`steel`, `steel-dark`) for rules and outlines. Type: Mukta for text (`font-sans`) and Rozha One
  for big headings (`font-display`), both from Indian type foundries. The landing hero shows four meal tiles (on phones a swipe row between the headline and the city box, so food and
  the button are on the first screen; founder, 2026-12-24: Indian thali, gym meal prep, veg protein bowl, Punjabi tiffin; `public/images/style-*.webp`, each linking to `/kitchens?style=`; made with Stable
  Diffusion XL, open licence that allows commercial use; captioned as an illustration and never shown as any kitchen's own food; tiles come in 320 and 640 px so
  the page stays within the LCP budget). `HeroDelivery` (`components/landing/hero-delivery.tsx`, founder 2026-12-22) now
  has its own large section, "From their kitchen to your door": someone orders on a phone, a local kitchen cooks, the
  kitchen's own unnamed side-view sedan brings a steel tiffin to the door; CSS only (`.hd-*` in globals.css), last
  frame shown still for reduced motion. Never put our name or a car brand on the car: kitchens deliver, we don't.
  The "How it works" tiffin animation (`ScrollTiffin` on phones, `Tiffin3D` on desktop) was removed with its section
  (founder, 2026-12-24: "I don't like the 3d tiffin box ... remove that section"); don't bring it back unasked. Avoid the template tells: cream backgrounds,
  numbered circles (except the founder's `Stepper`, `components/ui/stepper.tsx`, for anything with steps: ticked
  circles done, filled current, grey upcoming, joined by lines, labels under), decorative pills, all-caps labels, eyebrow labels above headings, "A · B · C" strings in customer
  pages (write a phrase instead), big-number stat tiles, and icons in tinted squares.
- **Two desktop home pages** (founder, 2026-12-24: "Can we make desktop version like this?", after the 21st.dev
  "meal-planning app landing page" template): admins pick one at `/admin/site` ("Home page", `set_home_design()`,
  audited; `platform_settings.home_design`, read by `home_design()` / `homeDesign()`, `20270217000000_home_design`); it
  changes the live site at once, no deploy. **Phones are the same with either** (both show the kitchen carousel). `original` is the page as it was at
  commit eac0964. `editorial` (the default) changes only screens 1024 px and wider (`[data-home=editorial]`, `.ed-*` in
  globals.css): a full-screen food photo that opens out (`EditorialHero`, `public/images/hero-desktop-*.webp`, loaded
  through `<picture media>` so phones never fetch it), an Instrument Serif headline (`font-editorial`), a floating frosted
  menu bar, a warm paper background (an exception to "no cream backgrounds", the founder's choice), rounded panels, and
  the kitchen carousel (founder: "it should be all kitchens", "see how clean it looks"): `KitchenOrbit`, adapted from
  "Dish Orbit Carousel" (21st.dev, MIT, credited in the file), GSAP. Since 2026-12-31 (founder: "show the dish
  animation ... on mobile version") it is on phones too, with either design, in its own phone layout, in place of the
  sample kitchen row; `KitchenOrbitLazy` loads it only once the visitor scrolls near it, so the first screen stays fast.
  Computers with the original design keep the row. It shows the sample kitchens, marked "Sample", each with a round plate picture
  (`samplePlate()`, `public/images/plates/`, Stable Diffusion XL; vegetarian-only kitchens never get meat or fish) and
  links to the kitchen and to compare; a rating shows only for real reviews. Scrolling passes through it once each way and never
  loops (a loop trapped the page between the hero and the sign-up box, 2026-12-24; arrows, keys and swipes still go
  round). Real kitchens join it only with their own
  photos. **"Revert to original"** (founder's words): switch `/admin/site` to Original (or `update
platform_settings set home_design = 'original'` through a migration if the admin page is unreachable); remove the
  new design's code only if the founder asks.
- App feel on phones (founder, 2026-12-23: "it should look like an app"): below `md` the marketing pages have a bottom
  tab bar (`components/landing/bottom-tabs.tsx`: Home, Kitchens, Catering, My orders; current tab `aria-current`),
  the header keeps only the logo and Join, the compare tray sits above the tab bar, `viewportFit: "cover"` with
  safe-area padding, no tap highlight, and buttons press down slightly (`.press`). Desktop keeps the header links.
- The footer reads "© 2026 Tiffin Picks", "© 2026–<year>" from 2027 on (Vancouver time).
- Small, typed components. No dead code, no unused dependencies.
- Server-only code lives in `src/server/` and imports `server-only`. The Supabase **service-role key is
  never imported into client code** and never prefixed `NEXT_PUBLIC_`.
- Every table has RLS enabled with explicit policies per role (anon, customer, vendor, admin), and
  each policy has a test.
- Index every foreign key (`supabase/tests/foreign-key-indexes.test.ts` fails otherwise); only columns kept for the
  record, like `*_by`, are listed there as exceptions.
- Functions called from a trigger or a security-invoker function are checked against whoever made the change, even
  when an `and` would skip the call. Local databases grant every function to `service_role`; the hosted one does not
  (payout setup broke on 2026-12-22 because the kitchen guard called `is_admin()` for the server,
  `20270201000000_server_can_save_kitchen_payouts`). Return early for roles a check doesn't apply to, and grant what
  the server needs explicitly.
- Functions are callable by PUBLIC unless revoked: every new function's migration revokes execute from public, anon
  and authenticated and grants it only to the roles that need it. `supabase/tests/function-grants.test.ts` lists every
  function anon may call and every security-definer function signed-in users may call, and fails on anything else.
- Grant table privileges explicitly in the migration that creates the table. The hosted project grants
  nothing by default, and local databases are set up the same way (`20261222010000_explicit_privileges`).
- Money: integer cents plus a `currency` column (`CAD`). Timestamps: `timestamptz`, UTC.
  Soft delete (`deleted_at`) where history matters.
- Admin actions write to `audit_log`.
- Email consent (CASL): checkbox unchecked by default; store consent text, version and timestamp.
- Legal pages and vendor agreement are placeholders marked **DRAFT — must be reviewed by a BC lawyer**.
  Health-authority guidance for kitchens lives in `src/lib/constants/health-authorities.ts`, summarised from
  the authorities' own websites with the date checked. Re-check it before launch and every few months, link to
  the official pages, and keep its TODO(compliance) until Fraser Health and VCH confirm the home-kitchen rules.
  Never write legal text and present it as final.
- Seed data is for local development only, clearly labelled SAMPLE, never loaded in production.
- Secrets: `.env.local` only (git-ignored). Commit `.env.example` with names, no values.

## Git workflow

- One branch per phase or feature (`phase-1/<feature>`), small commits, pull requests into `main`.
- Merge pull requests into `main` yourself once CI passes. The founder asked not to be asked about merging.
  (Phase-end review stops still apply: do not start the next phase without founder sign-off.)
- CI (`.github/workflows/ci.yml`) runs lint, format, types and unit tests, then RLS and E2E tests against a
  local Supabase stack, on every pull request. E2E runs against the built Worker in workerd.
- CI minutes are limited: read `.claude/skills/save-ci-minutes/SKILL.md` before pushing, opening, updating or
  landing a pull request, or changing a workflow. Test locally first and push once; docs-only changes skip CI, and
  pushes to `main` skip RLS and E2E (they ran in the pull request). In December 2026 the free 2,000 minutes ran out
  and the $0 budget stopped every job, so the founder made the repository public on 2026-12-24 (they may make it
  private again). Public repository: never commit personal names, personal emails or anything not meant for
  everyone; history keeps it even after deletion.
- `.github/workflows/supabase-migrations.yml` applies `supabase/migrations` to the hosted project when they
  change on `main`, gated by the `production` GitHub environment (founder approval).
- A pull request with a migration must not be merged until the hosted database has that migration:
  merging deploys the Worker at once, and new code against the old schema breaks the forms.
- Work may run in parallel on several branches. Before applying a branch's migration to the hosted database,
  make sure its timestamp is later than every migration already on `main` (rename the file if not), because the
  hosted database refuses a migration older than one it already has. After merging `main` into a branch,
  regenerate `database.types.ts` rather than hand-merging it.
- Replace or rename a column in two steps: first add the new column and keep the old one (the live site still
  writes it), then, once the new code is deployed, copy anything written in between and drop the old column.
- Stop for founder review at the end of each phase.

# Phase 2 plan: the MVP marketplace

**Status: approved by the founder on 2026-12-21, with the changes in "Founder decisions" below.**
The schema is proposed in [`schema-draft.sql`](./schema-draft.sql) (not applied; it lives outside
`supabase/migrations`).

## Goal

Customers find a permit-checked kitchen, pay for a plan, and get meals delivered by the kitchen. Kitchens sign
up, get approved, manage menus and orders, and get paid less our commission. Admins approve kitchens, handle
problems and run payouts. Stripe stays in **test mode** throughout.

## How it fits together

- **One app, three areas:** `/` and `/kitchens/...` for customers, `/kitchen` (vendor portal), `/admin`.
  The `/demo` pages become the real pages, and the sample kitchens move to local seed data only.
- **Sign-in:** Supabase email magic links, as admin uses today. One account role per person
  (customer, vendor or admin), stored in `profiles`.
- **Payments (Stripe Connect):**
  - Each kitchen gets an **Express** account. Stripe handles identity checks and bank details, so we never
    see them.
  - The customer pays the full plan up front through **Stripe Checkout**. The money is held on our
    platform account.
  - **Payouts every week** for meals actually delivered, minus commission and minus any refunds caused by
    that kitchen, through Stripe transfers that an admin approves.
  - This matches the rules: commission comes from the database, and vendor-failure refunds come off the
    next payout.
- **Plans are prepaid packs of meals** (trial, weekly, monthly), not Stripe subscriptions. Skips and
  pauses move meals to later dates, and cancelling refunds the meals not yet delivered. This keeps billing
  simple and makes partial refunds exact.
- **Kitchens go live only when** an admin has approved them and accepted a current permit document, and
  Stripe has enabled their payouts (`vendor_is_live()` in the schema). Only then does "Permit checked"
  appear. When a permit expires, the kitchen is hidden automatically.

## Milestones

Each milestone is a few pull requests. Migrations use expand then contract, every table gets explicit
grants and an RLS test for each policy, and every milestone ends with E2E tests on a phone-sized screen.

1. **Kitchen onboarding (vendor portal 1).**
   - Kitchen sign-up and profile.
   - Permit upload to a private bucket.
   - Accepting the agreement (placeholder text marked DRAFT).
   - Admin review queue: approve, reject, suspend or remove, all logged in `audit_log`.
   - Permit expiry tracking.
   - Stripe Express onboarding.
2. **Menus and plans (vendor portal 2).**
   - Menu items and plans with prices.
   - Delivery cities, days and time windows; delivery fee, minimum order, daily capacity and closed dates.
   - Allergen declarations.
3. **Browse and compare (customer app 1).**
   - The demo screens switch to live kitchens.
   - Filters: city, diet, allergens, price, delivery day, trial available.
   - The compare table gains the rows the brief lists. Each column gets an Order button.
4. **Checkout and My orders (customer app 2).**
   - Choose a plan and start date, then pay with Stripe Checkout. Stripe webhooks are stored once each in
     `stripe_events`, so a retried webhook never applies twice.
   - Order confirmation email through Resend.
   - My orders: pause, skip or cancel before the cutoff.
5. **Kitchen orders and delivery list.**
   - Accept or decline new orders. Declining refunds the customer in full.
   - A daily delivery list grouped by area.
   - Mark orders out for delivery, delivered or failed.
6. **Problems, reviews and money.**
   - Customers report an issue, with a photo.
   - Admins refund and record the deduction from the kitchen.
   - Reviews only after a delivered meal.
   - Weekly payout run (admins check, then approve).
   - Earnings page for kitchens.
   - Basic admin metrics.
7. **Catering.** A customer sends an event request, matching kitchens send quotes, and the customer
   accepts one and pays through the same checkout.

## Founder decisions

1. **Commission:** the default is **15%**, editable by admins. An admin can set a different rate for any
   kitchen (to bring on more kitchens). Each order keeps the rate it was placed at. Every change is logged
   in `audit_log`.
2. **Payouts per kitchen:** the default is weekly on Monday for the week before. An admin can set a different
   schedule for any kitchen: weekly, every two weeks or monthly, and the weekday.
3. **Health-authority guidance at sign-up:** kitchens see which health authority covers their city and what
   we ask them to upload, taken from official sources and marked "confirm with your health authority"
   until confirmed.
4. **Dispatch details:** when a kitchen marks an order "Out for delivery", the customer sees and is emailed
   the delivery window, the expected arrival time and who is delivering (a name and the kitchen's phone
   number; no live GPS). "Delivered" can include a photo of the drop-off.
5. **Defaults until you say otherwise:**
   - Changes and skips close 12 hours before the delivery window.
   - Cancelling refunds every undelivered meal.
   - Each kitchen sets its own delivery fee.
   - Catering is paid in full when a quote is accepted.
   - Catering comes last.

   All of these are settings, so they can change later.

## Added by the founder on 2026-12-22 ("build everything")

- **Customers:**
  - Gift a plan.
  - This week's menu, with skips by day.
  - Shared delivery at one address.
  - Renewal reminders, and holidays skipped automatically.
  - Ratings for taste, portion and on-time.
- **Kitchens:**
  - Tomorrow's prep sheet.
  - A delivery list sorted by area, with map links.
  - Permit expiry reminders.
  - Capacity limits with a waitlist.
- **Admin:**
  - Demand compared with kitchen coverage.
  - Kitchen health: on-time rate, refunds and complaints.
- **Reliability:**
  - A money ledger and a daily Stripe reconciliation.
  - Each Stripe event processed once.
  - Scheduled jobs.
  - Error alerts.
  - Dependency and secret scanning.
  - Performance checks.
  - Turning cities on one at a time.
  - Staging and backups need accounts only the founder can create.

### Status (2026-12-22, overnight)

Everything above is built and merged except staging and backups, which need the founder's accounts. Some parts
wait on the founder:

- **Shared delivery at one address:** kitchens see meals for one address as one stop; prices don't change (should
  customers at one address pay less?).
- **Error alerts:** errors are logged in one format for Workers Issues; the founder turns the alerts on in
  Cloudflare.
- **Scheduled jobs** run only once the `JOBS_SECRET` Actions secret reaches the workflow (it arrives empty now).

### Catering (milestone 7, 2026-12-22)

Built: requests, quotes, booking and payment through the same checkout, kitchen and admin pages. Open questions for
the founder: catering cancellation (today the plan rule applies: a full refund up to 12 hours before), how far ahead
an event must be (3 days, a setting), and whether customers should see a kitchen's rating on its quote.

## Kitchen accountability (founder, 2026-12-22)

- Kitchens carry the cost of refunds, chargebacks, Stripe dispute fees and negative balances they cause. Fraud
  by a customer when the kitchen delivered properly stays with Tiffin Picks.
- Four protections, defaults in admin, overridable per kitchen:
  - 10% reserve held back for the first 60 days after approval, then paid out.
  - First payout at least 14 days after the first delivery.
  - Up to 25 orders per delivery day during the first 60 days.
- The kitchen agreement outline (DRAFT, for the lawyer) lists every responsibility. It covers liability
  insurance; the amount is to be set before launch.
- Stripe setup confirmed in the dashboard: destination charges, platform covers losses and pays fees, Express
  dashboard, embedded onboarding. Kitchen payouts are set to manual and run by our own scheduled job, which
  applies each kitchen's schedule and protections.

## Needs outside advice before launch (not before building)

- **Sales tax:** whether GST applies to meals sold through a platform, and who collects it, the kitchen
  or Tiffin Picks. Ask an accountant. The `tax_cents` column exists, but no tax is charged until you
  confirm.
- **Legal:** a BC lawyer must write the vendor agreement, customer terms, refund policy and allergen
  wording.
- **Health authorities:** which documents count as a valid permit for home kitchens and caterers. Confirm
  with Fraser Health and Vancouver Coastal Health.
- **Stripe live mode:** only when you say so.

## Not in the MVP (unchanged)

Driver app or live tracking, cash on delivery, loyalty, in-app chat, native apps, unverified kitchens.

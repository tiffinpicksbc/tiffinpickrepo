-- Signed-in customers can change their own waitlist place (founder, 2026-12-23: signing in and then typing your email
-- again is double work). The server updates the row for the account's own email only (joinCustomerWaitlist), and
-- only these columns.
grant update (city, campus, diets, consent_email, consent_text, consent_version, consent_at)
  on public.waitlist_students to service_role;

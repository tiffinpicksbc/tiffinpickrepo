/**
 * Supabase sends one sign-in email per address per interval (a minute on the hosted project). A request inside it is
 * refused, but the code already sent still works, so the forms show the code box instead of an error.
 */
export function isResendTooSoon(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "over_email_send_rate_limit" ||
    /only request this after \d+ seconds?/i.test(error.message ?? "")
  );
}

/** An `ilike` pattern that matches this exact email, ignoring case (old waitlist rows may carry capitals). */
export function exactEmailPattern(email: string): string {
  return email.replace(/[\\%_]/g, "\\$&");
}

/**
 * Formats what someone types into a phone box as a 10-digit North American number, "604-555-0123".
 * A leading country code 1 is dropped and anything past 10 digits is cut off, so the box never shows a number
 * the server would refuse. The server still checks it (`requiredPhone`).
 */
export function formatPhoneTyping(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("1")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

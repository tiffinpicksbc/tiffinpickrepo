// Who may run a scheduled job: a caller sending `Authorization: Bearer <JOBS_SECRET>`.

export type JobAuth = "ok" | "not_configured" | "unauthorized";

const sha256 = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/**
 * Compares the bearer token with the secret in constant time: both are hashed first, so the comparison always
 * covers 32 bytes whatever their lengths, and every byte is compared.
 */
export async function checkJobAuth(authorization: string | null, secret: string | null): Promise<JobAuth> {
  if (!secret) return "not_configured";
  const token = authorization?.match(/^Bearer (.+)$/)?.[1] ?? "";
  const [a, b] = await Promise.all([sha256(token), sha256(secret)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0 && token.length > 0 ? "ok" : "unauthorized";
}

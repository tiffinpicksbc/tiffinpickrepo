// Stripe's API takes form-encoded bodies with bracketed keys: { capabilities: { transfers: { requested: true } } }
// becomes capabilities[transfers][requested]=true.

type Value = string | number | boolean | null | undefined | Value[] | { [key: string]: Value };

export function toStripeForm(params: Record<string, Value>): string {
  const out = new URLSearchParams();
  const walk = (prefix: string, value: Value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((v, i) => walk(`${prefix}[${i}]`, v));
    else if (typeof value === "object")
      for (const [k, v] of Object.entries(value)) walk(`${prefix}[${k}]`, v);
    else out.append(prefix, String(value));
  };
  for (const [k, v] of Object.entries(params)) walk(k, v);
  return out.toString();
}

/** Only test-mode keys are allowed until the founder approves live payments. */
export const isTestModeKey = (key: string) => /^(sk|rk)_test_/.test(key);

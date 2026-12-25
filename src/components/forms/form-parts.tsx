import Link from "next/link";
import { REGIONS, type CityOption } from "@/lib/constants/cities";
import { HONEYPOT_FIELD, type FormState } from "@/server/actions/form-state";

/** Visually hidden field that only bots fill in. */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        Leave this empty
        <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.status !== "error") return null;
  const count = Object.keys(state.errors ?? {}).length;
  return (
    <div role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
      {state.message ?? `Please fix ${count === 1 ? "the field" : `the ${count} fields`} marked below.`}
    </div>
  );
}

export function PrivacyNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm text-muted">
      {children}{" "}
      <Link href="/privacy" className="font-semibold text-brand underline">
        Read our privacy policy
      </Link>
      .
    </p>
  );
}

export const value = (state: FormState, key: string) => {
  const v = state.values?.[key];
  return typeof v === "string" ? v : undefined;
};

export const values = (state: FormState, key: string): string[] => {
  const v = state.values?.[key];
  return Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
};

/** Fires a Plausible custom event when analytics is enabled. */
export function trackEvent(name: string) {
  (window as Window & { plausible?: (event: string) => void }).plausible?.(name);
}

/** City dropdown grouped by region. Every form that asks "where" uses it, with the list from `serviceCities()`. */
export function CityOptions({ placeholder, cities }: { placeholder: string; cities: readonly CityOption[] }) {
  return (
    <>
      <option value="">{placeholder}</option>
      {REGIONS.map((r) => (
        <optgroup key={r.value} label={r.label}>
          {cities
            .filter((c) => c.region === r.value)
            .map((c) => (
              <option key={c.value} value={c.value} data-centre={c.centre?.join(",")}>
                {c.label}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}

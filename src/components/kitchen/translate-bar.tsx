"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { TIFFY } from "@/lib/tiffy/answer";
import { TRANSLATE_LANGS, translatable } from "@/lib/tiffy/translate";
import { translatePage, type TranslateState } from "@/server/actions/tiffy-translate";

/** The page's words, without this bar, form values or hidden text. */
function pageText(): string {
  const main = document.getElementById("main");
  if (!main) return "";
  const copy = main.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-tiffy-skip], script, style, [hidden], .sr-only").forEach((el) => el.remove());
  // innerText needs layout, so measure the copy off-screen.
  copy.style.position = "absolute";
  copy.style.left = "-99999px";
  document.body.appendChild(copy);
  const text = copy.innerText;
  copy.remove();
  return text;
}

/**
 * "Read this page in ਪੰਜਾਬੀ / हिन्दी / ગુજરાતી" at the top of kitchen-portal pages without customers' details
 * (founder, 2026-12-24). Tiffy's translation opens above the page; the English page stays as it is and is what
 * counts.
 */
export function TranslateBar() {
  const path = usePathname();
  const step = useSearchParams().get("step");
  const [state, action, pending] = useActionState<TranslateState, FormData>(translatePage, {
    status: "idle",
  });
  const [open, setOpen] = useState(true);
  if (!translatable(path, step)) return null;
  const lang = state.status === "done" ? TRANSLATE_LANGS.find((l) => l.value === state.lang) : undefined;

  return (
    <div data-tiffy-skip className="mb-6 print:hidden">
      <form
        action={(form) => {
          form.set("text", pageText());
          form.set("path", path);
          if (step) form.set("step", step);
          setOpen(true);
          action(form);
        }}
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted">Read this page in</span>
        {TRANSLATE_LANGS.map((l) => (
          <button
            key={l.value}
            type="submit"
            name="lang"
            value={l.value}
            lang={l.value}
            disabled={pending}
            className="press rounded-full border border-line bg-surface px-3 py-1 font-semibold hover:border-brand disabled:opacity-60"
          >
            {l.label}
            <span className="sr-only"> ({l.english})</span>
          </button>
        ))}
        {pending && (
          <span role="status" className="text-muted">
            {TIFFY} is translating…
          </span>
        )}
      </form>
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {state.message}
        </p>
      )}
      {state.status === "done" && open && lang && (
        <section
          aria-label={`This page in ${lang.english}`}
          className="mt-3 rounded-xl border border-brand/30 bg-brand-soft p-4"
        >
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-muted">
              {TIFFY}&rsquo;s translation into {lang.english}. It may have mistakes: the English page below is
              what counts, and please fill in the forms in English.
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-sm font-semibold text-brand underline"
            >
              Close
            </button>
          </div>
          <div
            lang={lang.value}
            className="mt-3 max-h-[60vh] overflow-y-auto leading-relaxed whitespace-pre-line"
          >
            {state.text}
          </div>
        </section>
      )}
    </div>
  );
}

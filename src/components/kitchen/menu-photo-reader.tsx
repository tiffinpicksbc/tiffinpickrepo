"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { DishForm } from "@/components/kitchen/menu-forms";
import { Button } from "@/components/ui/button";
import { TIFFY } from "@/lib/tiffy/answer";
import { readMenuPhoto, type MenuReadState } from "@/server/actions/tiffy-menu";

/** Longest side of the photo sent to Tiffy: enough to read a menu, small enough to stay fast and cheap. */
const MAX_SIDE = 1280;

/** Shrinks a photo in the browser to a JPEG (phones take 4 MB photos; menus read fine at 1280 px). */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("shrink"))), "image/jpeg", 0.82),
  );
}

/**
 * "Read my menu with Tiffy" on /kitchen/menu: the owner picks or takes a photo of their menu, Tiffy drafts the dishes,
 * and each draft opens as a dish form the owner checks and adds one by one. Nothing is saved until they do.
 */
export function MenuPhotoReader() {
  const [state, formAction, pending] = useActionState<MenuReadState, FormData>(readMenuPhoto, {
    status: "idle",
  });
  const [shrinking, setShrinking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const reading = shrinking || pending;

  async function read(file: File | undefined) {
    if (!file) return;
    setShrinking(true);
    let blob: Blob = file;
    try {
      blob = await shrink(file);
    } catch {
      // The browser couldn't open it (an unusual format); send it as it is and let the server decide.
    } finally {
      setShrinking(false);
    }
    const form = new FormData();
    form.set("photo", new File([blob], "menu.jpg", { type: blob.type || "image/jpeg" }));
    startTransition(() => formAction(form));
    if (input.current) input.current.value = "";
  }

  const error = state.status === "error" ? state.message : null;
  return (
    <div className="space-y-4">
      <p className="text-muted">
        Take a photo of your printed or handwritten menu and {TIFFY} will fill in the dishes for you. You
        check each one before it&rsquo;s added. {TIFFY} can make mistakes, especially with allergens.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          id="menu-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="sr-only"
          onChange={(e) => read(e.target.files?.[0])}
        />
        <Button type="button" onClick={() => input.current?.click()} disabled={reading}>
          {reading ? `${TIFFY} is reading your menu…` : `Read my menu with ${TIFFY}`}
        </Button>
        <label htmlFor="menu-photo" className="text-sm text-muted">
          A photo or screenshot of your menu
        </label>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {reading
          ? `${TIFFY} is reading your menu.`
          : state.status === "done"
            ? `${TIFFY} found ${state.dishes.length} dishes.`
            : ""}
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/5 p-3 font-medium text-danger"
        >
          {error}
        </p>
      )}
      {state.status === "done" && !reading && (
        <section aria-labelledby="tiffy-drafts" className="space-y-4">
          <h3 id="tiffy-drafts" className="text-lg font-semibold">
            {TIFFY} found {state.dishes.length} {state.dishes.length === 1 ? "dish" : "dishes"}. Check each
            one, then add it.
          </h3>
          <p className="text-sm text-muted">
            The allergens ticked are {TIFFY}&rsquo;s guesses and what the dish&rsquo;s name suggests. Add any
            others in your recipe and anything under &ldquo;May contain&rdquo; from your kitchen. You are
            responsible for them.
          </p>
          <ol className="space-y-4">
            {state.dishes.map((dish, i) => (
              <li key={`${dish.name}-${i}`} className="rounded-xl border border-line p-4">
                <DishForm
                  fromTiffy
                  idPrefix={`tiffy-${i}`}
                  current={{
                    id: "",
                    name: dish.name,
                    description: dish.description,
                    diets: dish.diets,
                    contains: dish.contains,
                    mayContain: [],
                  }}
                />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

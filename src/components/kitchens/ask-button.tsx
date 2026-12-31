"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ASKED_URL } from "@/lib/outside/asked";
import { askOutsideKitchen, noteOutsideAsk } from "@/server/actions/outside-kitchens";

const remembered = (id: string) => `tp-asked:${id}`;
const noSubscribe = () => () => {};

/**
 * "Ask them to join Tiffin Picks" (founder, 2026-12-31: one count with Clever Puffin's Tiffin Finder). The visitor's
 * own browser adds to Clever Puffin's count, so a person counts once per kitchen across both sites; no sign-in. Signed
 * in, we also note it on their account. Without JavaScript, or if Clever Puffin can't be reached, the form posts to
 * our own server as before (sign-in, then /save?ask=1).
 */
export function AskButton({
  kitchen,
  town,
  back,
  asked = false,
}: {
  kitchen: string;
  /** Where the visitor is looking, as "Surrey, BC". */
  town?: string;
  back: string;
  asked?: boolean;
}) {
  const [state, setState] = useState<"idle" | "sending" | "done">(asked ? "done" : "idle");
  const [message, setMessage] = useState<string | null>(null);
  // Asked before in this browser (signed out): remembered here, read after hydration.
  const before = useSyncExternalStore(
    noSubscribe,
    () => localStorage.getItem(remembered(kitchen)) === "1",
    () => false,
  );

  const fallback = useRef(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    // Second time round after Clever Puffin failed: let the form post to our server.
    if (fallback.current) return;
    event.preventDefault();
    const form = event.currentTarget;
    setState("sending");
    try {
      // No Content-Type header: Clever Puffin answers no preflight.
      const response = await fetch(ASKED_URL, { method: "POST", body: JSON.stringify({ kitchen, town }) });
      const answer = (await response.json()) as { thanks?: boolean; error?: string };
      if (answer.thanks) {
        localStorage.setItem(remembered(kitchen), "1");
        setState("done");
        setMessage("Thanks. We'll show them how many people want to order from them here.");
        void noteOutsideAsk(kitchen);
        return;
      }
      setState("idle");
      setMessage(answer.error ?? "Sorry, that didn't work. Please try again.");
    } catch {
      // Clever Puffin unreachable: fall back to our own form.
      fallback.current = true;
      form.requestSubmit();
    }
  }

  if (state === "done" || before) {
    return (
      <p role="status" className="text-sm font-semibold">
        {message ?? "You asked them to join"}
      </p>
    );
  }
  return (
    <form action={askOutsideKitchen} onSubmit={send}>
      <input type="hidden" name="kitchen" value={kitchen} />
      <input type="hidden" name="back" value={back} />
      <Button type="submit" disabled={state === "sending"} className="min-h-10 px-4 text-sm">
        Ask them to join Tiffin Picks
      </Button>
      {message && (
        <p role="alert" className="mt-2 text-sm">
          {message}
        </p>
      )}
    </form>
  );
}

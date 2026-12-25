"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const noSubscribe = () => () => {};

/** The kitchen's own invite link with Share (phones) and Copy buttons. */
export function KitchenInviteLink({ url, kitchen }: { url: string; kitchen: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => "share" in navigator,
    () => false,
  );
  return (
    <div className="space-y-3 print:hidden">
      <p className="rounded-xl border border-line bg-surface p-3 font-mono text-sm break-all">{url}</p>
      <div className="flex flex-wrap gap-3">
        {canShare && (
          <Button
            type="button"
            onClick={() =>
              navigator.share({ title: kitchen, text: `Order from ${kitchen} on Tiffin Picks:`, url })
            }
          >
            Share
          </Button>
        )}
        <Button
          type="button"
          variant={canShare ? "secondary" : "primary"}
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          Copy link
        </Button>
      </div>
      <p role="status" className="text-sm text-muted">
        {copied ? "Copied." : ""}
      </p>
    </div>
  );
}

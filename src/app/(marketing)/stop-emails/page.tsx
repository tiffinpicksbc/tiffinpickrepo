import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site";
import { stopEmails } from "@/server/actions/stop-emails";

export const metadata: Metadata = { title: "Stop emails", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Where the opt-out link in our emails to tiffin businesses leads. */
export default async function StopEmailsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t : "";
  const done = params.done;
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Stop emails from Tiffin Picks</h1>
      {done === "1" ? (
        <p role="status" className="mt-4 text-lg">
          Done. We won&apos;t email your business again. Sorry for the bother.
        </p>
      ) : done === "0" ? (
        <p role="status" className="mt-4 text-lg">
          We couldn&apos;t find that link. Please email {site.contactEmail} and we&apos;ll stop right away.
        </p>
      ) : (
        <form action={stopEmails} className="mt-4 space-y-4">
          <p className="text-lg text-muted">
            We wrote to your business about listing on Tiffin Picks. Press the button and we won&apos;t email
            you again.
          </p>
          <input type="hidden" name="t" value={token} />
          <Button type="submit">Stop emails</Button>
        </form>
      )}
    </div>
  );
}

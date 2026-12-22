"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import { dispatchDelivery, markDelivered, markFailed } from "@/server/actions/kitchen-dispatch";

const summary =
  "inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-line px-5 font-semibold hover:border-ink";

function Done({ state }: { state: FormState }) {
  return (
    <p role="status" className="text-sm font-semibold text-brand empty:hidden">
      {state.status === "success" ? state.message : ""}
    </p>
  );
}

/** Formless errors (from the database) above a form; field errors sit next to their fields. */
const TopError = ({ state }: { state: FormState }) =>
  state.status === "error" && !state.errors ? <FormMessage state={state} /> : null;

type Props = {
  deliveryId: string;
  /** For labels: whose meal this is. */
  who: string;
  status: "scheduled" | "out_for_delivery";
  windowStart: string;
  windowEnd: string;
};

/** Out for delivery, Delivered (optional photo) and Not delivered for one meal due today or earlier. */
export function DispatchActions({ deliveryId, who, status, windowStart, windowEnd }: Props) {
  const [sent, send, sending] = useActionState(dispatchDelivery, initialFormState);
  const [delivered, deliver, delivering] = useActionState(markDelivered, initialFormState);
  const [failed, fail, failing] = useActionState(markFailed, initialFormState);
  const busy = sending || delivering || failing;
  const id = deliveryId.slice(0, 8);
  const se = sent.errors ?? {};
  const fe = failed.errors ?? {};
  const de = delivered.errors ?? {};

  return (
    <div className="space-y-3 print:hidden">
      <Done state={sent} />
      <div className="flex flex-col gap-3">
        {status === "scheduled" && (
          <details open={sent.status === "error"}>
            <summary className={summary}>
              Out for delivery<span className="sr-only">: {who}</span>
            </summary>
            <form action={send} noValidate className="mt-3 space-y-4">
              <TopError state={sent} />
              <input type="hidden" name="deliveryId" value={deliveryId} />
              <Field id={`courier-${id}`} label="Who is delivering?" error={se.courier}>
                {(d) => (
                  <Input
                    id={`courier-${id}`}
                    name="courier"
                    maxLength={60}
                    required
                    autoComplete="name"
                    defaultValue={value(sent, "courier") ?? ""}
                    aria-invalid={!!se.courier}
                    aria-describedby={d}
                  />
                )}
              </Field>
              <fieldset className="space-y-2">
                <legend className="font-semibold">Expected arrival</legend>
                <div className="grid grid-cols-2 gap-3">
                  <Field id={`eta-from-${id}`} label="From" error={se.etaFrom}>
                    {(d) => (
                      <Input
                        id={`eta-from-${id}`}
                        name="etaFrom"
                        type="time"
                        required
                        defaultValue={value(sent, "etaFrom") ?? windowStart}
                        aria-describedby={d}
                      />
                    )}
                  </Field>
                  <Field id={`eta-to-${id}`} label="To" error={se.etaTo}>
                    {(d) => (
                      <Input
                        id={`eta-to-${id}`}
                        name="etaTo"
                        type="time"
                        required
                        defaultValue={value(sent, "etaTo") ?? windowEnd}
                        aria-invalid={!!se.etaTo}
                        aria-describedby={d}
                      />
                    )}
                  </Field>
                </div>
              </fieldset>
              <p className="text-sm text-muted">
                The customer sees this name, the arrival time and your kitchen&apos;s phone number.
              </p>
              <Button type="submit" disabled={busy}>
                Send out
              </Button>
            </form>
          </details>
        )}

        <details open={delivered.status === "error"}>
          <summary className={summary}>
            Delivered<span className="sr-only">: {who}</span>
          </summary>
          <form action={deliver} noValidate className="mt-3 space-y-4">
            <TopError state={delivered} />
            <input type="hidden" name="deliveryId" value={deliveryId} />
            <Field
              id={`photo-${id}`}
              label="Photo of the drop-off"
              optional
              hint="Only the customer and our team can see it."
              error={de.photo}
            >
              {(d) => (
                <Input
                  id={`photo-${id}`}
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic"
                  className="py-2.5"
                  aria-invalid={!!de.photo}
                  aria-describedby={d}
                />
              )}
            </Field>
            <Button type="submit" disabled={busy}>
              Mark delivered
            </Button>
          </form>
        </details>

        <details open={failed.status === "error"}>
          <summary className={summary}>
            Not delivered<span className="sr-only">: {who}</span>
          </summary>
          <form action={fail} noValidate className="mt-3 space-y-4">
            <TopError state={failed} />
            <input type="hidden" name="deliveryId" value={deliveryId} />
            <Field id={`reason-${id}`} label="What went wrong?" error={fe.reason}>
              {(d) => (
                <Textarea
                  id={`reason-${id}`}
                  name="reason"
                  required
                  minLength={3}
                  maxLength={300}
                  defaultValue={value(failed, "reason") ?? ""}
                  aria-invalid={!!fe.reason}
                  aria-describedby={d}
                />
              )}
            </Field>
            <Button type="submit" variant="dark" disabled={busy}>
              Mark not delivered
            </Button>
          </form>
        </details>
      </div>
    </div>
  );
}

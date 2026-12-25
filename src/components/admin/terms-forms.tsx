"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PAYOUT_FREQUENCIES, WEEKDAYS } from "@/lib/marketplace/terms";
import {
  updateCommissionModel,
  updateKitchenTerms,
  updateCreditRules,
  updateOrderRules,
  updatePlatformTerms,
} from "@/server/actions/admin-terms";
import { initialFormState, type FormState } from "@/server/actions/form-state";

function Saved({ state }: { state: FormState }) {
  return (
    <p role="status" className="min-h-6 text-sm font-semibold text-brand">
      {state.status === "success" ? state.message : ""}
    </p>
  );
}

type ProtectionValues = {
  reservePercent: string;
  newKitchenDays: string;
  firstPayoutDelayDays: string;
  orderLimit: string;
};

/** The four new-kitchen protections. On the platform form every field is required except the order limit; on a
 * kitchen's form blank means "use the default" and the placeholders show the defaults. */
function ProtectionFields({
  prefix,
  state,
  current,
  defaults,
}: {
  prefix: string;
  state: FormState;
  current: ProtectionValues;
  defaults?: ProtectionValues;
}) {
  const e = state.errors ?? {};
  const blank = defaults ? "Leave blank for the default." : undefined;
  const fields = [
    {
      name: "reserve",
      label: "Reserve held back (%)",
      hint: `Share of each payout kept during the new-kitchen period, then paid out. ${blank ?? ""}`,
      value: current.reservePercent,
      placeholder: defaults?.reservePercent,
      mode: "decimal" as const,
    },
    {
      name: "newKitchenDays",
      label: "New-kitchen period (days)",
      hint: `Counted from first approval. ${blank ?? ""}`,
      value: current.newKitchenDays,
      placeholder: defaults?.newKitchenDays,
      mode: "numeric" as const,
    },
    {
      name: "firstPayoutDelayDays",
      label: "First payout delay (days)",
      hint: `Days after the first delivery before the first payout. ${blank ?? ""}`,
      value: current.firstPayoutDelayDays,
      placeholder: defaults?.firstPayoutDelayDays,
      mode: "numeric" as const,
    },
    {
      name: "orderLimit",
      label: "Daily order limit while new",
      hint: defaults
        ? "Leave blank for the default. Enter 0 for no limit."
        : "Orders per delivery day. Leave blank for no limit.",
      value: current.orderLimit,
      placeholder: defaults?.orderLimit || (defaults ? "No limit" : undefined),
      mode: "numeric" as const,
    },
  ];
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">New-kitchen protections</legend>
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((f) => (
          <Field
            key={f.name}
            id={`${prefix}-${f.name}`}
            label={f.label}
            hint={f.hint.trim()}
            error={e[f.name]}
          >
            {(d) => (
              <Input
                id={`${prefix}-${f.name}`}
                name={f.name}
                inputMode={f.mode}
                placeholder={f.placeholder}
                defaultValue={value(state, f.name) ?? f.value}
                aria-invalid={!!e[f.name]}
                aria-describedby={d}
              />
            )}
          </Field>
        ))}
      </div>
    </fieldset>
  );
}

type PlatformDefaults = {
  commissionPercent: string;
  payoutFrequency: string;
  payoutWeekday: number;
  protections: ProtectionValues;
};

export function PlatformTermsForm({ current }: { current: PlatformDefaults }) {
  const [state, action, pending] = useActionState(updatePlatformTerms, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="p-commission" label="Default commission (%)" error={e.commission}>
          {(d) => (
            <Input
              id="p-commission"
              name="commission"
              inputMode="decimal"
              required
              defaultValue={value(state, "commission") ?? current.commissionPercent}
              aria-invalid={!!e.commission}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="p-frequency" label="Default payouts" error={e.payoutFrequency}>
          {(d) => (
            <Select
              id="p-frequency"
              name="payoutFrequency"
              defaultValue={value(state, "payoutFrequency") ?? current.payoutFrequency}
              aria-describedby={d}
            >
              {PAYOUT_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="p-weekday" label="Payout day" error={e.payoutWeekday}>
          {(d) => (
            <Select
              id="p-weekday"
              name="payoutWeekday"
              defaultValue={value(state, "payoutWeekday") ?? String(current.payoutWeekday)}
              aria-describedby={d}
            >
              {WEEKDAYS.map((w, i) => (
                <option key={w} value={i + 1}>
                  {w}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <ProtectionFields prefix="p" state={state} current={current.protections} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save defaults"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

type KitchenTerms = {
  vendorId: string;
  commissionPercent: string; // "" = default
  payoutFrequency: string; // "default" or a frequency
  payoutWeekday: string; // "default" or 1-7
  protections: ProtectionValues; // "" = default
  note: string;
};

export function KitchenTermsForm({
  current,
  defaults,
  defaultProtections,
}: {
  current: KitchenTerms;
  defaults: string[];
  defaultProtections: ProtectionValues;
}) {
  const [state, action, pending] = useActionState(updateKitchenTerms, initialFormState);
  const e = state.errors ?? {};
  const [defaultCommission, defaultFrequency, defaultWeekday] = defaults;
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="vendorId" value={current.vendorId} />
      <Field
        id="k-commission"
        label="Commission (%)"
        hint={`Leave blank to use the default (${defaultCommission}).`}
        error={e.commission}
      >
        {(d) => (
          <Input
            id="k-commission"
            name="commission"
            inputMode="decimal"
            placeholder={defaultCommission?.replace("%", "")}
            defaultValue={value(state, "commission") ?? current.commissionPercent}
            aria-invalid={!!e.commission}
            aria-describedby={d}
            className="sm:max-w-48"
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="k-frequency" label="Payouts" error={e.payoutFrequency}>
          {(d) => (
            <Select
              id="k-frequency"
              name="payoutFrequency"
              defaultValue={value(state, "payoutFrequency") ?? current.payoutFrequency}
              aria-describedby={d}
            >
              <option value="default">Default ({defaultFrequency})</option>
              {PAYOUT_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="k-weekday" label="Payout day" error={e.payoutWeekday}>
          {(d) => (
            <Select
              id="k-weekday"
              name="payoutWeekday"
              defaultValue={value(state, "payoutWeekday") ?? current.payoutWeekday}
              aria-describedby={d}
            >
              <option value="default">Default ({defaultWeekday})</option>
              {WEEKDAYS.map((w, i) => (
                <option key={w} value={i + 1}>
                  {w}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <ProtectionFields
        prefix="k"
        state={state}
        current={current.protections}
        defaults={defaultProtections}
      />
      <Field
        id="k-note"
        label="Why these terms?"
        optional
        hint="For other admins, for example “Launch offer until March”."
        error={e.note}
      >
        {(d) => (
          <Textarea
            id="k-note"
            name="note"
            maxLength={300}
            defaultValue={value(state, "note") ?? current.note}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save kitchen terms"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

type OrderRules = {
  changeCutoffHours: string;
  cateringMinDaysAhead: string;
  cateringCancelHours: string;
  leavingNoticeDays: string;
};

const RULE_FIELDS: { name: keyof OrderRules; label: string; hint: string }[] = [
  {
    name: "changeCutoffHours",
    label: "Changes close (hours before a delivery)",
    hint: "Customers can skip, pause or cancel a meal until this many hours before its window. 1 to 72.",
  },
  {
    name: "cateringMinDaysAhead",
    label: "Catering notice (days ahead)",
    hint: "The earliest event date a customer can ask catering for. 1 to 30.",
  },
  {
    name: "cateringCancelHours",
    label: "Catering free cancellation, default (hours)",
    hint: "For kitchens that haven't set their own. Kitchens can still pick 12 hours to 14 days. 12 to 336.",
  },
  {
    name: "leavingNoticeDays",
    label: "Notice a kitchen gives before leaving (days)",
    hint: "Its last delivery day must be at least this far away. 0 to 60.",
  },
];

/** The order rules every customer and kitchen sees. */
export function OrderRulesForm({ current }: { current: OrderRules }) {
  const [state, action, pending] = useActionState(updateOrderRules, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        {RULE_FIELDS.map((f) => (
          <Field key={f.name} id={`rule-${f.name}`} label={f.label} hint={f.hint} error={e[f.name]}>
            {(d) => (
              <Input
                id={`rule-${f.name}`}
                name={f.name}
                inputMode="numeric"
                required
                className="w-32"
                defaultValue={value(state, f.name) ?? current[f.name]}
                aria-invalid={!!e[f.name]}
                aria-describedby={d}
              />
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save order rules"}
      </Button>
      <Saved state={state} />
    </form>
  );
}

const CREDIT_FIELDS = [
  {
    name: "launchCredit",
    label: "Waitlist welcome credit ($)",
    hint: "Off a customer's first plan. 0 = off.",
  },
  { name: "creditAmount", label: "Thank-you credit ($)", hint: "Given for every amount below. 0 = off." },
  { name: "creditEvery", label: "For every ($ of meals delivered)", hint: "0 = no thank-you credits." },
  {
    name: "creditMinOrder",
    label: "Smallest plan a credit works on ($)",
    hint: "Keeps credits off tiny orders.",
  },
  { name: "creditDays", label: "Credits last (days)", hint: "7 to 365." },
  {
    name: "referralCredit",
    label: "Credit for inviting a friend ($)",
    hint: "When the friend gets a meal from a plan at least the smallest plan above. 0 = off.",
  },
  { name: "referralLimit", label: "Friends a month", hint: "Most invite credits one person gets a month." },
] as const;

export type CreditRuleValues = Record<(typeof CREDIT_FIELDS)[number]["name"], string>;

/** Tiffin Picks credit amounts. A credit is only used where our commission covers it, so it never costs the kitchen. */
export function CreditRulesForm({ current }: { current: CreditRuleValues }) {
  const [state, action, pending] = useActionState(updateCreditRules, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        {CREDIT_FIELDS.map((f) => (
          <Field key={f.name} id={`credit-${f.name}`} label={f.label} hint={f.hint} error={e[f.name]}>
            {(d) => (
              <Input
                id={`credit-${f.name}`}
                name={f.name}
                inputMode="numeric"
                required
                className="w-32"
                defaultValue={value(state, f.name) ?? current[f.name]}
                aria-invalid={!!e[f.name]}
                aria-describedby={d}
              />
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save credit rules"}
      </Button>
      <Saved state={state} />
    </form>
  );
}

const MODEL_FIELDS = [
  {
    name: "foundIntroMonths",
    label: "First rate lasts (months)",
    hint: "On a customer we found, the default commission above applies for this long with each kitchen.",
  },
  { name: "foundLater", label: "Then (%)", hint: "Commission on a customer we found, after those months." },
  {
    name: "own",
    label: "Kitchen's own customers (%)",
    hint: "Customers who joined through the kitchen's link.",
  },
  {
    name: "linkDays",
    label: "Kitchen link remembered (days)",
    hint: "So a signup a few days later still counts.",
  },
  {
    name: "claimDays",
    label: '"I already knew this customer" (days)',
    hint: "How long after a first order a kitchen can claim a customer. 0 = never.",
  },
  {
    name: "ownWelcomeCredit",
    label: "Welcome credit, kitchen's own customers ($)",
    hint: "Instead of the welcome credit. They get no thank-you credits. 0 = off.",
  },
] as const;

export type CommissionModelValues = Record<(typeof MODEL_FIELDS)[number]["name"], string>;

/** Commission by who found the customer (founder, 2026-12-25: 15% for 2 months, then 10%; 5% for the kitchen's own). */
export function CommissionModelForm({ current }: { current: CommissionModelValues }) {
  const [state, action, pending] = useActionState(updateCommissionModel, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        {MODEL_FIELDS.map((f) => (
          <Field key={f.name} id={`model-${f.name}`} label={f.label} hint={f.hint} error={e[f.name]}>
            {(d) => (
              <Input
                id={`model-${f.name}`}
                name={f.name}
                inputMode="decimal"
                required
                className="w-32"
                defaultValue={value(state, f.name) ?? current[f.name]}
                aria-invalid={!!e[f.name]}
                aria-describedby={d}
              />
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save commission rules"}
      </Button>
      <Saved state={state} />
    </form>
  );
}

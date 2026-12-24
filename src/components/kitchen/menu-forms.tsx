"use client";

import { useActionState } from "react";
import { FormMessage, value, values } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select, Textarea } from "@/components/ui/field";
import { ALLERGENS } from "@/lib/constants/allergens";
import type { CityOption } from "@/lib/constants/cities";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { ISO_WEEKDAYS, PLAN_KINDS } from "@/lib/validation/menu";
import { MEAL_STYLES } from "@/lib/constants/meal-styles";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import {
  addClosedDate,
  saveDayMenu,
  saveDeliverySettings,
  saveDish,
  savePlan,
} from "@/server/actions/kitchen-menu";

function Saved({ state }: { state: FormState }) {
  return (
    <p role="status" className="min-h-6 text-sm font-semibold text-brand">
      {state.status === "success" ? state.message : ""}
    </p>
  );
}

const allergenOptions = ALLERGENS.map((a) => ({ value: a.value, label: a.label }));

export type DishValues = {
  id: string;
  name: string;
  description: string;
  diets: string[];
  contains: string[];
  mayContain: string[];
};

/**
 * Adds a dish (empty `current`) or edits one. Allergens are declared per dish. `fromTiffy` is a dish Tiffy drafted
 * from a menu photo: its allergens are only suggestions, so the owner must tick that they checked it before saving.
 */
export function DishForm({
  current,
  fromTiffy,
  idPrefix,
}: {
  current?: DishValues;
  fromTiffy?: boolean;
  /** Unique field ids when several new-dish forms are on one page. */
  idPrefix?: string;
}) {
  const [state, action, pending] = useActionState(saveDish, initialFormState);
  const e = state.errors ?? {};
  const p = idPrefix ?? (current?.id ? `dish-${current.id.slice(0, 8)}` : "dish-new");
  if (fromTiffy && state.status === "success") {
    return (
      <p role="status" className="font-semibold text-brand">
        {state.message}
      </p>
    );
  }
  const picked = (key: keyof DishValues, fallback: string[]) =>
    state.status === "error" && state.values ? values(state, key) : fallback;
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <Field id={`${p}-name`} label="Dish name" error={e.name}>
        {(d) => (
          <Input
            id={`${p}-name`}
            name="name"
            maxLength={80}
            required
            defaultValue={value(state, "name") ?? current?.name ?? ""}
            aria-invalid={!!e.name}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field id={`${p}-description`} label="Description" optional error={e.description}>
        {(d) => (
          <Textarea
            id={`${p}-description`}
            name="description"
            maxLength={300}
            defaultValue={value(state, "description") ?? current?.description ?? ""}
            aria-describedby={d}
          />
        )}
      </Field>
      <ChoiceGroup
        name="diets"
        legend="Suitable for"
        type="checkbox"
        options={PICKABLE_DIETS}
        selected={picked("diets", current?.diets ?? [])}
        error={e.diets}
      />
      <ChoiceGroup
        name="contains"
        legend="Contains"
        type="checkbox"
        optional
        options={allergenOptions}
        selected={picked("contains", current?.contains ?? [])}
        error={e.contains}
      />
      <ChoiceGroup
        name="mayContain"
        legend="May contain (cross-contact in your kitchen)"
        type="checkbox"
        optional
        options={allergenOptions}
        selected={picked("mayContain", current?.mayContain ?? [])}
        error={e.mayContain}
      />
      {fromTiffy && (
        <div>
          <input type="hidden" name="fromTiffy" value="1" />
          <label className="flex items-start gap-3 font-semibold">
            <input
              type="checkbox"
              name="checked"
              value="1"
              required
              className="mt-1 size-5 accent-brand"
              aria-invalid={!!e.checked}
              aria-describedby={e.checked ? `${p}-checked-error` : undefined}
            />
            <span>
              I checked this dish: its name, what it&rsquo;s suitable for, and every allergen it contains.
            </span>
          </label>
          {e.checked && (
            <p id={`${p}-checked-error`} className="mt-1 text-sm font-semibold text-danger">
              {e.checked}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : current?.id ? "Save dish" : "Add dish"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

/** Ticks the dishes served on one date of the weekly menu. */
export function DayMenuForm({
  date,
  label,
  dishes,
  selected,
}: {
  date: string;
  label: string;
  dishes: { id: string; name: string }[];
  selected: string[];
}) {
  const [state, action, pending] = useActionState(saveDayMenu, initialFormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="date" value={date} />
      <ChoiceGroup
        name="dishes"
        legend={label}
        type="checkbox"
        options={dishes.map((d) => ({ value: d.id, label: d.name }))}
        selected={selected}
        error={state.errors?.dishes}
      />
      <div className="flex items-center gap-4">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : `Save ${label.split(",")[0]}`}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

export type PlanValues = {
  id?: string;
  kind: string;
  name: string;
  whatIsInAMeal: string;
  meals: string;
  price: string;
  styles?: readonly string[];
  proteinGrams?: string;
};

export function PlanForm({ current }: { current?: PlanValues }) {
  const [state, action, pending] = useActionState(savePlan, initialFormState);
  const e = state.errors ?? {};
  const p = current?.id ? `plan-${current.id.slice(0, 8)}` : "plan-new";
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={`${p}-name`} label="Plan name" hint="For example “Weekday lunch”." error={e.name}>
          {(d) => (
            <Input
              id={`${p}-name`}
              name="name"
              maxLength={60}
              defaultValue={value(state, "name") ?? current?.name ?? ""}
              aria-invalid={!!e.name}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id={`${p}-kind`} label="Type" error={e.kind}>
          {(d) => (
            <Select
              id={`${p}-kind`}
              name="kind"
              defaultValue={value(state, "kind") ?? current?.kind ?? "weekly"}
              aria-describedby={d}
            >
              {PLAN_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id={`${p}-meals`} label="Number of meals" error={e.meals}>
          {(d) => (
            <Input
              id={`${p}-meals`}
              name="meals"
              inputMode="numeric"
              defaultValue={value(state, "meals") ?? current?.meals ?? ""}
              aria-invalid={!!e.meals}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id={`${p}-price`}
          label="Price for the plan ($)"
          hint="Before delivery fee and tax."
          error={e.price}
        >
          {(d) => (
            <Input
              id={`${p}-price`}
              name="price"
              inputMode="decimal"
              defaultValue={value(state, "price") ?? current?.price ?? ""}
              aria-invalid={!!e.price}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field
        id={`${p}-meal`}
        label="What is in each meal"
        hint="For example “Dal, sabzi, 4 rotis, rice and salad”."
        error={e.whatIsInAMeal}
      >
        {(d) => (
          <Textarea
            id={`${p}-meal`}
            name="whatIsInAMeal"
            maxLength={300}
            defaultValue={value(state, "whatIsInAMeal") ?? current?.whatIsInAMeal ?? ""}
            aria-invalid={!!e.whatIsInAMeal}
            aria-describedby={d}
          />
        )}
      </Field>
      <ChoiceGroup
        name="styles"
        legend="Meal style (pick any that fit)"
        type="checkbox"
        optional
        options={MEAL_STYLES}
        selected={state.values ? values(state, "styles") : [...(current?.styles ?? [])]}
        error={e.styles}
      />
      <Field
        id={`${p}-protein`}
        label="Protein in each meal, in grams"
        optional
        hint="Your own estimate, shown as “about 35 g protein, the kitchen's estimate”. Leave it empty if you're not sure."
        error={e.proteinGrams}
      >
        {(d) => (
          <Input
            id={`${p}-protein`}
            name="proteinGrams"
            inputMode="numeric"
            className="w-28"
            defaultValue={value(state, "proteinGrams") ?? current?.proteinGrams ?? ""}
            aria-invalid={!!e.proteinGrams}
            aria-describedby={d}
          />
        )}
      </Field>
      <p className="text-sm text-muted">
        You answer for these like you do for allergens: pick High protein only if protein is the main part of
        every meal in this plan.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : current?.id ? "Save plan" : "Add plan"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

export type DeliveryValues = {
  cities: string[];
  fee: string;
  minimum: string;
  capacity: string;
  days: Record<number, { start: string; end: string } | undefined>;
};

export function DeliveryForm({
  current,
  cities,
}: {
  current: DeliveryValues;
  cities: readonly CityOption[];
}) {
  const [state, action, pending] = useActionState(saveDeliverySettings, initialFormState);
  const e = state.errors ?? {};
  const sent = state.status === "error" && state.values;
  const dayOn = (n: number) => (sent ? value(state, `day-${n}`) === "on" : !!current.days[n]);
  return (
    <form action={action} noValidate className="space-y-6">
      <FormMessage state={state} />
      <ChoiceGroup
        name="cities"
        legend="Cities you deliver to"
        type="checkbox"
        options={cities.map((c) => ({ value: c.value, label: c.label }))}
        selected={sent ? values(state, "cities") : current.cities}
        error={e.cities}
      />
      <fieldset aria-describedby={e.days ? "days-error" : undefined} className="space-y-3">
        <legend className="mb-1.5 font-semibold">Delivery days and windows</legend>
        <p className="text-sm text-muted">Tick each day you deliver and the window customers can expect.</p>
        {ISO_WEEKDAYS.map((day) => (
          <div
            key={day.value}
            className="grid grid-cols-[7rem_1fr] items-start gap-3 sm:grid-cols-[8rem_1fr]"
          >
            <label className="flex min-h-11 items-center gap-2 font-medium">
              <input
                type="checkbox"
                name={`day-${day.value}`}
                defaultChecked={dayOn(day.value)}
                className="size-4 accent-[#0e6b4f]"
              />
              {day.label}
            </label>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`start-${day.value}`}>
                  {day.label} window starts
                </label>
                <Input
                  id={`start-${day.value}`}
                  name={`start-${day.value}`}
                  type="time"
                  step={900}
                  defaultValue={
                    value(state, `start-${day.value}`) ?? current.days[day.value]?.start ?? "11:30"
                  }
                  className="w-32"
                />
                <span aria-hidden="true">to</span>
                <label className="sr-only" htmlFor={`end-${day.value}`}>
                  {day.label} window ends
                </label>
                <Input
                  id={`end-${day.value}`}
                  name={`end-${day.value}`}
                  type="time"
                  step={900}
                  defaultValue={value(state, `end-${day.value}`) ?? current.days[day.value]?.end ?? "13:30"}
                  aria-invalid={!!e[`end-${day.value}`]}
                  aria-describedby={e[`end-${day.value}`] ? `end-${day.value}-error` : undefined}
                  className="w-32"
                />
              </div>
              {e[`end-${day.value}`] && (
                <p id={`end-${day.value}-error`} className="text-sm font-medium text-danger">
                  {e[`end-${day.value}`]}
                </p>
              )}
            </div>
          </div>
        ))}
        {e.days && (
          <p id="days-error" className="text-sm font-medium text-danger">
            {e.days}
          </p>
        )}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="fee" label="Delivery fee ($)" hint="Per delivery. 0 for free." error={e.fee}>
          {(d) => (
            <Input
              id="fee"
              name="fee"
              inputMode="decimal"
              defaultValue={value(state, "fee") ?? current.fee}
              aria-invalid={!!e.fee}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="minimum" label="Minimum order ($)" hint="0 for none." error={e.minimum}>
          {(d) => (
            <Input
              id="minimum"
              name="minimum"
              inputMode="decimal"
              defaultValue={value(state, "minimum") ?? current.minimum}
              aria-invalid={!!e.minimum}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id="capacity"
          label="Most meals per day"
          optional
          hint="Blank for no limit."
          error={e.capacity}
        >
          {(d) => (
            <Input
              id="capacity"
              name="capacity"
              inputMode="numeric"
              defaultValue={value(state, "capacity") ?? current.capacity}
              aria-invalid={!!e.capacity}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save delivery settings"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

export function ClosedDateForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(addClosedDate, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="closed-date" label="Closed on" error={e.date}>
          {(d) => (
            <Input
              id="closed-date"
              name="date"
              type="date"
              min={today}
              defaultValue={value(state, "date") ?? ""}
              aria-invalid={!!e.date}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id="closed-reason"
          label="Reason"
          optional
          hint="Shown to customers, e.g. “Diwali”."
          error={e.reason}
        >
          {(d) => (
            <Input
              id="closed-reason"
              name="reason"
              maxLength={120}
              defaultValue={value(state, "reason") ?? ""}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding…" : "Add closed date"}
        </Button>
        <Saved state={state} />
      </div>
    </form>
  );
}

"use client";

import { useRef, useState } from "react";
import { AllergenList } from "@/components/demo/allergens";
import { Button } from "@/components/ui/button";
import type { Allergen } from "@/lib/constants/allergens";
import { cn } from "@/lib/cn";

// The sample kitchen portal on /demo/kitchen-dashboard (founder, 2026-12-24: "this sample kitchen does not help
// kitchen owners ... I can't click on any of the tabs"). Tabs match the real portal; every button works on the
// sample only, in this browser, and nothing is saved.

export type DemoTabsData = {
  orderBy: string;
  deliveries: {
    customer: string;
    cityLabel: string;
    area: string;
    meal: "Veg" | "Non-veg";
    plan: string;
    note?: string;
  }[];
  menu: readonly { day: string; dishes: string }[];
  allergens: { contains: readonly Allergen[]; mayContain: readonly Allergen[] };
  plans: { name: string; price: string; perMeal?: string }[];
  newOrders: readonly {
    customer: string;
    area: string;
    plan: string;
    meals: number;
    starts: string;
    paid: string;
  }[];
  payouts: readonly { date: string; amount: string }[];
};

const TABS = [
  { key: "today", label: "Today" },
  { key: "orders", label: "New orders" },
  { key: "menu", label: "Menu" },
  { key: "plans", label: "Plans" },
  { key: "money", label: "Money" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export function KitchenDemoTabs({ data }: { data: DemoTabsData }) {
  const [tab, setTab] = useState<Tab>("today");
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (i: number) => {
    const next = (i + TABS.length) % TABS.length;
    setTab(TABS[next].key);
    refs.current[next]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label="Kitchen portal sections (sample)"
        className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-2"
      >
        {TABS.map((t, i) => (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`demo-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`demo-panel-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(i + 1);
              if (e.key === "ArrowLeft") move(i - 1);
            }}
            className={cn(
              "shrink-0 border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap",
              tab === t.key ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t.label}
            {t.key === "orders" && (
              <span className="ml-1.5 rounded-full bg-brand px-1.5 text-xs text-white">2</span>
            )}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`demo-panel-${tab}`}
        aria-labelledby={`demo-tab-${tab}`}
        tabIndex={0}
        className="space-y-5 p-4 sm:p-6"
      >
        {tab === "today" && <Today data={data} />}
        {tab === "orders" && <NewOrders data={data} />}
        {tab === "menu" && <Menu data={data} />}
        {tab === "plans" && <Plans data={data} />}
        {tab === "money" && <Money data={data} />}
      </div>
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-brand-soft p-3 text-sm">{children}</p>;
}

function Today({ data }: { data: DemoTabsData }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  const veg = data.deliveries.filter((d) => d.meal === "Veg").length;
  const byCity = new Map<string, DemoTabsData["deliveries"]>();
  for (const d of data.deliveries) byCity.set(d.cityLabel, [...(byCity.get(d.cityLabel) ?? []), d]);
  return (
    <>
      <div>
        <h3 className="text-lg font-bold">Tomorrow you cook {data.deliveries.length} meals</h3>
        <p className="mt-1 text-muted">
          {veg} veg and {data.deliveries.length - veg} non-veg: {data.menu[0].dishes}. Orders for tomorrow
          close at {data.orderBy}.
        </p>
      </div>
      <Hint>
        Press &ldquo;Delivered&rdquo; when you drop a meal off. The customer is told it has arrived.
      </Hint>
      {[...byCity].map(([city, rows]) => (
        <section key={city} aria-label={`Deliveries in ${city}`}>
          <h4 className="font-semibold">
            {city} <span className="font-normal text-muted">({rows.length})</span>
          </h4>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {rows.map((d) => (
              <li key={d.customer} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div>
                  <p className="font-medium">
                    {d.customer} <span className="font-normal text-muted">· {d.area}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {d.meal}, {d.plan.toLowerCase()} plan
                    {d.note && <span className="font-semibold text-ink"> · Note: {d.note}</span>}
                  </p>
                </div>
                {done.has(d.customer) ? (
                  <span className="text-sm font-semibold text-brand">Delivered ✓</span>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-9 px-3 text-sm"
                    onClick={() => setDone(new Set(done).add(d.customer))}
                  >
                    Delivered
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function NewOrders({ data }: { data: DemoTabsData }) {
  const [answers, setAnswers] = useState<Record<string, "accepted" | "declined">>({});
  return (
    <>
      <h3 className="text-lg font-bold">New orders</h3>
      <Hint>
        Customers have already paid. Accept to start their meals, or decline if you&apos;re full: they get all
        their money back.
      </Hint>
      <ul className="space-y-3">
        {data.newOrders.map((o) => (
          <li key={o.customer} className="rounded-xl border border-line bg-surface p-4">
            <p className="font-semibold">
              {o.customer} <span className="font-normal text-muted">· {o.area}</span>
            </p>
            <p className="mt-1 text-sm text-muted">
              {o.plan}: {o.meals} meals from {o.starts}. Paid {o.paid}.
            </p>
            {answers[o.customer] ? (
              <p className="mt-3 text-sm font-semibold text-brand">
                {answers[o.customer] === "accepted"
                  ? "Accepted. It's on your list from Monday."
                  : "Declined. The customer is refunded."}
              </p>
            ) : (
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  className="min-h-9 px-3 text-sm"
                  onClick={() => setAnswers({ ...answers, [o.customer]: "accepted" })}
                >
                  Accept
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-9 px-3 text-sm"
                  onClick={() => setAnswers({ ...answers, [o.customer]: "declined" })}
                >
                  Decline
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Menu({ data }: { data: DemoTabsData }) {
  return (
    <>
      <h3 className="text-lg font-bold">This week&apos;s menu</h3>
      <Hint>
        Type what you&apos;re cooking each day. Customers see it with their order, so they know what&apos;s
        coming.
      </Hint>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {data.menu.map((m) => (
          <li key={m.day} className="flex gap-3 p-3">
            <span className="w-10 shrink-0 font-semibold">{m.day}</span>
            <span className="text-muted">{m.dishes}</span>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-line bg-surface p-3 text-sm">
        <p className="font-semibold">Allergens customers see</p>
        <AllergenList allergens={data.allergens} className="mt-1" />
      </div>
    </>
  );
}

function Plans({ data }: { data: DemoTabsData }) {
  return (
    <>
      <h3 className="text-lg font-bold">Your plans and prices</h3>
      <Hint>Pick a ready-made plan (trial, weekly, monthly) and add your price, or make your own.</Hint>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {data.plans.map((p) => (
          <li key={p.name} className="flex justify-between gap-3 p-3">
            <span>{p.name}</span>
            <span className="font-semibold">
              {p.price} {p.perMeal && <span className="font-normal text-muted">({p.perMeal} a meal)</span>}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Money({ data }: { data: DemoTabsData }) {
  return (
    <>
      <h3 className="text-lg font-bold">Money</h3>
      <Hint>
        Customers pay online when they order, so you never chase money. We keep a commission on the food
        price; your delivery fee is all yours. You see the exact rate before you sign up.
      </Hint>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {data.payouts.map((p) => (
          <li key={p.date} className="flex justify-between gap-3 p-3">
            <span>Paid to your bank, {p.date}</span>
            <span className="font-semibold">{p.amount}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

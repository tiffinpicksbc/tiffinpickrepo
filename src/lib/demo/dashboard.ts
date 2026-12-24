// MADE-UP ORDERS FOR THE KITCHEN DASHBOARD DEMO (/demo/kitchen-dashboard). Not real people.

import type { City } from "@/lib/constants/cities";

export type DemoDelivery = {
  customer: string;
  city: City;
  area: string;
  meal: "Veg" | "Non-veg";
  plan: "Trial" | "Weekly" | "Monthly";
  note?: string;
};

export const DEMO_DELIVERIES: readonly DemoDelivery[] = [
  { customer: "Aman S.", city: "surrey", area: "Near KPU Surrey", meal: "Veg", plan: "Monthly" },
  {
    customer: "Priya K.",
    city: "surrey",
    area: "Newton",
    meal: "Non-veg",
    plan: "Weekly",
    note: "Less spicy",
  },
  { customer: "Harleen G.", city: "surrey", area: "Near SFU Surrey", meal: "Veg", plan: "Monthly" },
  { customer: "Rohan M.", city: "surrey", area: "Fleetwood", meal: "Non-veg", plan: "Trial" },
  { customer: "Simran D.", city: "surrey", area: "Cloverdale", meal: "Veg", plan: "Weekly" },
  { customer: "Karan B.", city: "delta", area: "North Delta", meal: "Non-veg", plan: "Monthly" },
  { customer: "Neha P.", city: "delta", area: "North Delta", meal: "Veg", plan: "Weekly", note: "No onion" },
  { customer: "Arjun T.", city: "langley_city", area: "Near KPU Langley", meal: "Veg", plan: "Monthly" },
  { customer: "Meera R.", city: "white_rock", area: "Uptown", meal: "Veg", plan: "Trial" },
];

export const DEMO_WEEK_MENU = [
  { day: "Mon", dishes: "Dal makhani, aloo gobi, rotis, jeera rice" },
  { day: "Tue", dishes: "Rajma, bhindi, rotis, rice · chicken curry for non-veg" },
  { day: "Wed", dishes: "Kadhi pakora, mix veg, rotis, rice" },
  { day: "Thu", dishes: "Chole, aloo methi, rotis, rice · egg curry for non-veg" },
  { day: "Fri", dishes: "Paneer butter masala, dal, rotis, pulao · butter chicken for non-veg" },
  { day: "Sat", dishes: "Sarson da saag, makki di roti, rice" },
] as const;

/** People on the waitlist in this kitchen's cities, for the demo only. */
export const DEMO_WAITLIST_NEARBY = 148;

/** New orders waiting for the sample kitchen to accept, for the demo only. */
export const DEMO_NEW_ORDERS = [
  {
    customer: "Ishaan V.",
    area: "Near SFU Surrey",
    plan: "1-week trial",
    meals: 5,
    starts: "Monday",
    paidCents: 6499,
  },
  {
    customer: "Gurleen K.",
    area: "Newton",
    plan: "20 meals a month",
    meals: 20,
    starts: "Monday",
    paidCents: 22999,
  },
] as const;

/** Sample payouts to the kitchen's bank, for the demo only. */
export const DEMO_PAYOUTS = [
  { date: "Monday, Jan 11", amountCents: 41285 },
  { date: "Monday, Jan 4", amountCents: 38420 },
  { date: "Monday, Dec 28", amountCents: 29875 },
] as const;

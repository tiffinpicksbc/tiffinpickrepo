// TODO(legal): a BC lawyer must write the vendor agreement. This is a plain-language outline of what the
// founder has decided, shown as a DRAFT so kitchens know what to expect. It is not final legal text.
//
// Founder's position (2026-12-22): Tiffin Picks is the platform that brings customers and kitchens together.
// Kitchens are accountable for everything they control: their food, permits, allergens, delivery, customer
// service and taxes, and the cost of refunds, chargebacks and losses they cause.

export const VENDOR_AGREEMENT_VERSION = "draft-2026-12-22";

export const VENDOR_AGREEMENT_SECTIONS = [
  {
    title: "Who does what",
    points: [
      "Tiffin Picks is a marketplace. We list your kitchen, take customers' payments for you and pay you out. We do not cook, check your food or deliver.",
      "You run your own business. You cook, package and deliver your orders, and you are responsible for them.",
    ],
  },
  {
    title: "Permits and food safety",
    points: [
      "You hold a valid health operating permit for the kitchen you cook in and FOODSAFE Level 1 (or equivalent), and you follow your health authority's rules.",
      "You upload a renewed permit before the current one expires. If it lapses, or a health authority restricts your kitchen, your listing is hidden and you tell us within 24 hours.",
      "You are responsible for the safety of your food, including how it is stored, cooked, packed and kept hot or cold on the way.",
      "You carry liability insurance for your food business (the amount will be set before launch).",
    ],
  },
  {
    title: "Menus, allergens and listings",
    points: [
      "Everything you publish is accurate and kept up to date: menus, ingredients, allergens, prices, photos, delivery areas and times.",
      "You declare every allergen you use and any risk of cross-contact, and you answer customers' allergen questions honestly.",
    ],
  },
  {
    title: "Orders, delivery and customers",
    points: [
      "You deliver the orders you accept, on the day and in the time window you set, and mark them delivered.",
      "If you cannot deliver, you tell the customer and us as early as possible.",
      "You reply to customer issues within 24 hours and help put things right.",
      "You use customers' names, addresses and phone numbers only to deliver their orders, keep them private and never use them for your own marketing.",
    ],
  },
  {
    title: "Money",
    points: [
      "Tiffin Picks keeps a commission on each order at the rate in your kitchen terms. Each order keeps the rate it was placed at.",
      "Payouts follow your payout schedule. Refunds, chargebacks and Stripe dispute fees for problems caused by your kitchen (a missed or late delivery, wrong, spoiled or unsafe food, undeclared allergens) come off your next payout.",
      "As a new kitchen, a reserve may be held back from your payouts and released at the end of your new-kitchen period, your first payout may be delayed, and your daily orders may be limited. Your terms show the exact numbers.",
      "If your balance goes negative, it is taken from your next payouts. If you leave with a negative balance, you repay it.",
      "You are responsible for your own income tax, and for GST/PST registration and filing where they apply to you.",
    ],
  },
  {
    title: "Stopping",
    points: [
      "We can pause or remove your listing, and hold payouts while we look into a problem, if you break these rules or customers may be at risk.",
      "You can leave at any time after delivering the orders you have accepted.",
    ],
  },
] as const;

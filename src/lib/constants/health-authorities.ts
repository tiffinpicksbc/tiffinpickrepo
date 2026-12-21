import type { City } from "./cities";

// Which regional health authority issues food permits in each service city, and what they ask for.
// Source: each authority's own website, checked 2026-12-21. Rules change: re-check before launch and every
// few months. TODO(compliance): confirm with Fraser Health and Vancouver Coastal Health whether home kitchens
// can be permitted for tiffin, and which authority covers Tsawwassen First Nation and UBC / UEL.

export const HEALTH_INFO_CHECKED_ON = "2026-12-21";

export const HEALTH_AUTHORITIES = {
  fraser: {
    name: "Fraser Health",
    region: "Burnaby to White Rock to Hope",
    permitsUrl:
      "https://www.fraserhealth.ca/health-topics-a-to-z/food-safety/requirements-for-food-businesses",
    foodsafeUrl: "https://www.fraserhealth.ca/health-topics-a-to-z/food-safety/foodsafe-courses",
  },
  vch: {
    name: "Vancouver Coastal Health",
    region: "Vancouver, Richmond, the North Shore, Bowen Island and Lions Bay",
    permitsUrl: "https://www.vch.ca/en/service/food-service-permits-and-health-approvals",
    foodsafeUrl: "https://www.foodsafe.ca",
  },
} as const;

export type HealthAuthorityId = keyof typeof HEALTH_AUTHORITIES;

export const CITY_HEALTH_AUTHORITY: Record<City, HealthAuthorityId> = {
  vancouver: "vch",
  richmond: "vch",
  north_vancouver_city: "vch",
  north_vancouver_district: "vch",
  west_vancouver: "vch",
  bowen_island: "vch",
  lions_bay: "vch",
  ubc_uel: "vch",
  burnaby: "fraser",
  surrey: "fraser",
  coquitlam: "fraser",
  port_coquitlam: "fraser",
  port_moody: "fraser",
  new_westminster: "fraser",
  delta: "fraser",
  langley_city: "fraser",
  langley_township: "fraser",
  maple_ridge: "fraser",
  pitt_meadows: "fraser",
  white_rock: "fraser",
  tsawwassen_first_nation: "fraser",
  anmore: "fraser",
  belcarra: "fraser",
  abbotsford: "fraser",
  chilliwack: "fraser",
  mission: "fraser",
  hope: "fraser",
  kent: "fraser",
  harrison_hot_springs: "fraser",
};

export const healthAuthorityFor = (city: string) =>
  city in CITY_HEALTH_AUTHORITY ? HEALTH_AUTHORITIES[CITY_HEALTH_AUTHORITY[city as City]] : undefined;

/** What both authorities ask of a business that cooks food for people to eat right away (tiffin, catering). */
export const PERMIT_STEPS = [
  {
    title: "A health operating permit for the kitchen you cook in",
    body: "Businesses that prepare food for people to eat right away, including caterers, need a permit from their health authority. Permits cannot be transferred to a new owner.",
  },
  {
    title: "A food safety plan and a sanitation plan",
    body: "Written steps for handling food safely and keeping the kitchen clean. Both authorities link to templates.",
  },
  {
    title: "FOODSAFE Level 1",
    body: "The owner needs FOODSAFE Level 1 (or equivalent), and someone with it must be on site whenever you are cooking.",
  },
  {
    title: "Floor plans and an inspection",
    body: "You send your application, menu and floor plans. An environmental health officer inspects the kitchen before approving it.",
  },
] as const;

/** What Tiffin Picks asks a kitchen to upload before it can go live. */
export const DOCUMENTS_WE_CHECK = [
  "Your health operating permit, showing the address of the kitchen where you cook",
  "The FOODSAFE Level 1 certificate of the owner or the person who cooks",
] as const;

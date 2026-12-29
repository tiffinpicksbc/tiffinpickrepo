import { describe, expect, it } from "vitest";
import { BUILT_IN_CITIES, CITIES, type CityOption } from "@/lib/constants/cities";
import { CITY_CENTRES } from "@/lib/constants/city-centres";
import { PLACES } from "./places";
import {
  addablePlaces,
  checkNewCity,
  cityCentre,
  findPlace,
  km,
  matchTown,
  nearestFirst,
  OUTSIDE_CITY,
  placeKey,
  resolveWhere,
  townSuggestions,
} from "./towns";

const cities: CityOption[] = BUILT_IN_CITIES;

describe("place list", () => {
  it("has the 280 places the founder checked, each once", () => {
    expect(PLACES).toHaveLength(280);
    expect(new Set(PLACES.map((p) => placeKey(p.name))).size).toBe(280);
  });

  it("points only at our own cities, inside Metro Vancouver and the Fraser Valley", () => {
    const ours = new Set<string>(CITIES.map((c) => c.value));
    for (const p of PLACES) {
      if (p.city) expect(ours.has(p.city), p.name).toBe(true);
      expect(p.lat, p.name).toBeGreaterThan(48.95);
      expect(p.lat, p.name).toBeLessThan(49.65);
      expect(p.lng, p.name).toBeGreaterThan(-123.5);
      expect(p.lng, p.name).toBeLessThan(-121.2);
    }
  });

  it("maps the neighbourhoods the founder named", () => {
    for (const n of ["Fleetwood", "Newton", "Cloverdale"]) expect(findPlace(n)?.city).toBe("surrey");
    expect(findPlace("Ladner")?.city).toBe("delta");
    expect(findPlace("ladner ")?.city).toBe("delta");
  });

  it("never sends one of our own city names to another city", () => {
    for (const c of cities) {
      const p = findPlace(c.short);
      if (p) expect(p.city, c.short).toBe(c.value);
    }
  });
});

describe("matchTown", () => {
  it("knows our cities by name, places by the list, and nothing else", () => {
    expect(matchTown("Surrey", cities)).toEqual({ city: "surrey", town: null, place: null });
    expect(matchTown("newton", cities)).toMatchObject({ city: "surrey", town: "Newton" });
    expect(matchTown("Cultus Lake", cities)).toMatchObject({ city: null, town: "Cultus Lake" });
    expect(matchTown("Kamloops", cities)).toBeUndefined();
  });

  it("drops a place's city once that city is no longer on the list", () => {
    const withoutSurrey = cities.filter((c) => c.value !== "surrey");
    expect(matchTown("Newton", withoutSurrey)).toMatchObject({ city: null, town: "Newton" });
  });
});

describe("resolveWhere", () => {
  it("lets a picked city win and keeps the town", () => {
    expect(resolveWhere({ city: "surrey", town: " Newton " }, cities)).toEqual({
      ok: true,
      city: "surrey",
      town: "Newton",
    });
  });

  it("works the city out from the town when none is picked (no JavaScript)", () => {
    expect(resolveWhere({ town: "Ladner" }, cities)).toEqual({ ok: true, city: "delta", town: "Ladner" });
    expect(resolveWhere({ city: OUTSIDE_CITY, town: "Ladner" }, cities)).toEqual({
      ok: true,
      city: "delta",
      town: "Ladner",
    });
  });

  it("signs up a town outside our cities with no city", () => {
    expect(resolveWhere({ city: OUTSIDE_CITY, town: "Kamloops" }, cities)).toEqual({
      ok: true,
      city: null,
      town: "Kamloops",
    });
    expect(resolveWhere({ city: OUTSIDE_CITY, town: "Cultus Lake" }, cities)).toEqual({
      ok: true,
      city: null,
      town: "Cultus Lake",
    });
  });

  it("asks for a city or a town", () => {
    expect(resolveWhere({}, cities)).toMatchObject({ ok: false, field: "city" });
    expect(resolveWhere({ city: OUTSIDE_CITY }, cities)).toMatchObject({ ok: false, field: "town" });
    expect(resolveWhere({ town: "Kamloops" }, cities)).toMatchObject({ ok: false, field: "city" });
    expect(resolveWhere({ city: "axu", town: "" }, cities)).toMatchObject({ ok: false, field: "city" });
  });
});

describe("townSuggestions", () => {
  it("offers our cities and the places, sorted, without repeats", () => {
    const s = townSuggestions(cities);
    expect(s).toContain("Surrey");
    expect(s).toContain("Newton");
    expect(new Set(s.map(placeKey)).size).toBe(s.length);
    expect([...s].sort((a, b) => a.localeCompare(b))).toEqual(s);
  });
});

describe("nearestFirst", () => {
  const k = (name: string, base: string) => ({ business_name: name, base_city: base });
  it("sorts kitchens by their base city's distance, unknown last", () => {
    const newton = findPlace("Newton")!;
    const sorted = nearestFirst(
      [k("Far", "chilliwack"), k("Unknown", "nowhere"), k("Near", "surrey"), k("Mid", "delta")],
      [newton.lat, newton.lng],
      (c) => cityCentre(c, cities, CITY_CENTRES),
    );
    expect(sorted.map((x) => x.business_name)).toEqual(["Near", "Mid", "Far", "Unknown"]);
  });

  it("measures kilometres", () => {
    expect(km([49.2827, -123.1207], [49.1913, -122.849])).toBeGreaterThan(20);
    expect(km([49.2827, -123.1207], [49.1913, -122.849])).toBeLessThan(25);
  });
});

describe("checkNewCity", () => {
  it("takes a place on the list with its spelling and map point", () => {
    const r = checkNewCity("cultus lake", false, cities);
    expect(r).toMatchObject({ ok: true, label: "Cultus Lake" });
  });

  it("refuses a city on the list and a neighbourhood of one", () => {
    expect(checkNewCity("Surrey", true, cities)).toMatchObject({ ok: false });
    const r = checkNewCity("Newton", true, cities);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.label).toContain("part of Surrey");
  });

  it("asks 'Are you sure?' for a name the list doesn't have", () => {
    const r = checkNewCity("axu", false, cities);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.confirm).toBeDefined();
    expect(checkNewCity("Squamish", true, cities)).toEqual({ ok: true, label: "Squamish", place: null });
  });

  it("offers only places not part of a city we serve", () => {
    const addable = addablePlaces(cities);
    expect(addable).toContain("Cultus Lake");
    expect(addable).not.toContain("Newton");
  });
});

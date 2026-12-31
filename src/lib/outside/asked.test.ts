import { describe, expect, it } from "vitest";
import { askedText, askTown, readAsked } from "./asked";

describe("the shared people-waiting count", () => {
  it("reads Clever Puffin's answer and ignores anything else", () => {
    const m = readAsked({
      kitchens: { "sample-a": { people: 7, towns: { "Surrey, BC": 6, "Abbotsford, BC": 1 } } },
    });
    expect(m.get("sample-a")).toEqual({ people: 7, towns: { "Surrey, BC": 6, "Abbotsford, BC": 1 } });
    expect(readAsked({ kitchens: {} }).size).toBe(0);
    expect(readAsked({ nope: true }).size).toBe(0);
    expect(readAsked({ kitchens: { x: { people: -1 } } }).size).toBe(0);
    expect(readAsked({ kitchens: { x: { people: 2 } } }).get("x")).toEqual({ people: 2, towns: {} });
  });

  it("shows the number from 1 person on, with the towns", () => {
    const a = { people: 7, towns: { "Surrey, BC": 6, "Abbotsford, BC": 1 } };
    expect(askedText(a)).toBe(
      "7 people want to order from them on Tiffin Picks: 6 from Surrey, 1 from Abbotsford",
    );
    expect(askedText({ people: 0, towns: {} })).toBeNull();
    expect(askedText({ people: 1, towns: { "Surrey, BC": 1 } })).toBe(
      "1 person wants to order from them on Tiffin Picks: 1 from Surrey",
    );
    expect(askedText(undefined)).toBeNull();
    expect(
      askedText({ people: 9, towns: { "A, BC": 3, "B, BC": 2, "C, BC": 2, "D, BC": 1, "E, BC": 1 } }),
    ).toBe(
      "9 people want to order from them on Tiffin Picks: 3 from A, 2 from B, 2 from C, 2 from other towns",
    );
  });

  it("sends the town as Town, BC", () => {
    expect(askTown("Surrey")).toBe("Surrey, BC");
    expect(askTown("Guildford, BC")).toBe("Guildford, BC");
    expect(askTown(null)).toBeUndefined();
  });
});

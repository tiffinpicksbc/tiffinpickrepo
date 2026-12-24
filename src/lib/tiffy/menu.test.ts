import { describe, expect, it } from "vitest";
import { extractJson, responseNeurons, responseText } from "@/lib/tiffy/answer";
import { parseMenuDraft, wordAllergens } from "@/lib/tiffy/menu";

// The answer Tiffy gave for a test menu on 2026-12-24 (mistral-small-3.1 on Workers AI), trimmed.
const ANSWER =
  '```json\n{"dishes":[' +
  '{"name":"Dal Makhani","description":"black lentils, butter, cream","diets":["vegetarian"],"likely_allergens":["milk"]},' +
  '{"name":"Paneer Butter Masala","description":"cottage cheese in tomato gravy, cashew","diets":["vegetarian"],"likely_allergens":["milk","tree_nuts"]},' +
  '{"name":"Chicken Curry","description":"home style, bone-in","diets":["non_veg"],"likely_allergens":[]},' +
  '{"name":"Butter Roti (2)","description":"whole wheat","diets":["vegetarian","gluten_free"],"likely_allergens":[]},' +
  '{"name":"Aloo Gobi","description":"potato & cauliflower dry sabzi","diets":["vegetarian","vegan","gluten_free"],"likely_allergens":[]}' +
  "]}\n```";

describe("Tiffy's menu reader", () => {
  it("reads the dishes out of a fenced answer", () => {
    const dishes = parseMenuDraft(extractJson(ANSWER));
    expect(dishes?.map((d) => d.name)).toEqual([
      "Dal Makhani",
      "Paneer Butter Masala",
      "Chicken Curry",
      "Butter Roti",
      "Aloo Gobi",
    ]);
  });

  it("adds allergens the words show, which Tiffy missed (butter roti has wheat and milk)", () => {
    const roti = parseMenuDraft(extractJson(ANSWER))!.find((d) => d.name === "Butter Roti")!;
    expect(roti.contains).toEqual(expect.arrayContaining(["wheat", "milk"]));
  });

  it("never suggests gluten-free, vegan, Jain or halal, only veg or non-veg", () => {
    const dishes = parseMenuDraft(extractJson(ANSWER))!;
    expect(dishes.find((d) => d.name === "Aloo Gobi")!.diets).toEqual(["veg"]);
    expect(dishes.find((d) => d.name === "Chicken Curry")!.diets).toEqual(["non_veg"]);
    for (const d of dishes) expect(d.diets.every((x) => x === "veg" || x === "non_veg")).toBe(true);
  });

  it("calls a dish non-veg when its words name meat, egg or fish, whatever Tiffy said", () => {
    const [d] = parseMenuDraft({ dishes: [{ name: "Egg Bhurji", diets: ["vegetarian"] }] })!;
    expect(d.diets).toEqual(["non_veg"]);
    expect(d.contains).toContain("egg");
  });

  it("drops unknown allergens, duplicates and nameless rows, and maps Tiffy's other words", () => {
    const dishes = parseMenuDraft({
      dishes: [
        { name: "Prawn Curry", likely_allergens: ["crustaceans", "gluten", "Milk"] },
        { name: "prawn curry" },
        { name: "" },
        { description: "no name" },
      ],
    })!;
    expect(dishes).toHaveLength(1);
    expect(dishes[0].contains).toEqual(expect.arrayContaining(["shellfish", "milk"]));
    expect(dishes[0].contains).not.toContain("gluten");
  });

  it("knows Hindi and Punjabi food words", () => {
    expect(wordAllergens("Kaju katli")).toContain("tree_nuts");
    expect(wordAllergens("Sarson da saag with makki roti")).toEqual(
      expect.arrayContaining(["mustard", "wheat"]),
    );
    expect(wordAllergens("Jeera rice")).toEqual([]);
  });

  it("takes a single allergen written without a list", () => {
    const dishes = parseMenuDraft({
      dishes: [{ name: "Kheer", diets: "vegetarian", likely_allergens: "milk" }],
    })!;
    expect(dishes[0].contains).toEqual(["milk"]);
    expect(dishes[0].diets).toEqual(["veg"]);
  });

  it("returns null when the answer isn't a menu", () => {
    expect(parseMenuDraft(extractJson("Sorry, I can't read this."))).toBeNull();
    expect(parseMenuDraft(extractJson('{"dishes":[]}'))).toEqual([]);
  });

  it("reads text and neurons from either answer shape", () => {
    expect(responseText({ response: "hi" })).toBe("hi");
    expect(responseText({ choices: [{ message: { content: "hey" } }] })).toBe("hey");
    expect(responseText(null)).toBeNull();
    expect(responseNeurons({ usage: { neurons: 35.9 } })).toBe(35.9);
    expect(responseNeurons({ usage: {} })).toBeNull();
  });
});

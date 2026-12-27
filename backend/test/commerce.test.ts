import { it, expect, vi } from "vitest";
import { open, allowed, stage, stages } from "../src/commerce.js";
import { User, Restaurant, Dish } from "../src/models.js";
it("checks overnight IST and closed flag", () => {
  const r = new Restaurant({ open_hours: "18:00-02:00", is_open: true });
  expect(open(r, Date.parse("2026-01-01T19:00Z"))).toBe(true);
  expect(open(r, Date.parse("2026-01-01T20:30Z"))).toBe(false);
  r.is_open = false;
  expect(open(r, Date.parse("2026-01-01T19:00Z"))).toBe(false);
});
it("simulates every stage and caps delivery", () => {
  expect([0, 1, 2, 3, 4, 10].map((i) => stage(i * 100, 100))).toEqual([
    ...stages,
    "DELIVERED",
  ]);
});
it.each(["veg", "jain", "eggetarian", "nonveg"])(
  "checks %s and allergens",
  (diet) => {
    const u = new User({ diet, allergens: ["soy"] });
    expect(allowed(u, new Dish({ veg_type: "egg" }))).toBe(
      ["nonveg", "eggetarian"].includes(diet),
    );
    expect(
      allowed(
        u,
        new Dish({ veg_type: "veg", jain_friendly: true, allergens: ["soy"] }),
      ),
    ).toBe(false);
    expect(allowed(u, new Dish({ veg_type: "veg", jain_friendly: true }))).toBe(
      true,
    );
  },
);

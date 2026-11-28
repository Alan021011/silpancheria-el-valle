import { describe, expect, it } from "vitest";
import { catalog } from "./catalog";
import { cartToItems, flavorSummary, INGREDIENTS, ingredientNames, itemLabel, itemsToCart, lineKey, MENU, qtyOf, SODA_ID, SUPPLY_NAMES } from "./menu";

describe("public menu stays in step with the official data", () => {
  it("has the same products, categories and areas", () => {
    expect(MENU.map(({ id, name, category, area }) => ({ id, name, category, area }))).toEqual(
      catalog.products.map(({ id, name, category, area }) => ({ id, name, category, area })),
    );
  });

  it("has the same supply names", () => {
    expect(SUPPLY_NAMES).toEqual(Object.fromEntries(catalog.supplies.map((s) => [s.id, s.name])));
  });

  it("lists the supplies of each recipe, except the bottled soda", () => {
    for (const p of MENU) {
      const recipe = catalog.recipes[p.id].map((l) => l.supply_id).sort();
      expect([...INGREDIENTS[p.id]].sort()).toEqual(p.id === SODA_ID ? [] : recipe);
      expect(ingredientNames(p.id, "es").every((n) => !n.startsWith("INS-"))).toBe(true);
    }
  });

  it("carries no prices, costs or quantities", () => {
    expect(JSON.stringify({ MENU, INGREDIENTS })).not.toMatch(/price|cost|qty|stock/i);
  });
});

describe("cart with soda brands", () => {
  const cart = { "PROD-01": 2, [lineKey(SODA_ID, "cocacola")]: 2, [lineKey(SODA_ID, "fanta")]: 1 };

  it("keeps one order line per product, with the brands inside", () => {
    expect(cartToItems(cart)).toEqual([
      { product_id: "PROD-01", qty: 2 },
      { product_id: SODA_ID, qty: 3, flavors: { cocacola: 2, fanta: 1 } },
    ]);
    expect(qtyOf(cart, SODA_ID)).toBe(3);
  });

  it("never goes above the shared stock of all brands", () => {
    expect(cartToItems(cart, { "PROD-01": 1, [SODA_ID]: 2 })).toEqual([
      { product_id: "PROD-01", qty: 1 },
      { product_id: SODA_ID, qty: 2, flavors: { cocacola: 2 } },
    ]);
    expect(cartToItems(cart, { "PROD-01": 0, [SODA_ID]: 0 })).toEqual([]);
  });

  it("rebuilds the same cart from an order", () => {
    expect(itemsToCart(cartToItems(cart))).toEqual(cart);
    expect(itemsToCart([{ product_id: SODA_ID, qty: 3, flavors: { pepsi: 1 } }])).toEqual({ [lineKey(SODA_ID, "pepsi")]: 1, [SODA_ID]: 2 });
  });

  it("tells the bar which bottles to serve, and which have no brand", () => {
    expect(flavorSummary({ product_id: SODA_ID, qty: 3, flavors: { cocacola: 2 } }, "es")).toBe("2 Coca-Cola, 1 sin marca");
    expect(itemLabel({ product_id: SODA_ID, qty: 1, flavors: { fanta: 1 } }, "en")).toBe("Soda (500 ml) · 1 Fanta");
    expect(itemLabel({ product_id: "PROD-01", qty: 1 }, "es")).toBe("Silpancho Clásico Cochabambino");
  });
});

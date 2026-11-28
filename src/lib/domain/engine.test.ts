// Official live-demo case: every expected value comes from data/caso_practico.json.
import { describe, expect, it } from "vitest";
import { catalog, initialPrices, initialStock, officialTestCase as tc } from "./catalog";
import {
  deductOrder,
  marginPct,
  orderConsumption,
  orderTotal,
  productCost,
  round2,
  routeOrder,
  stockAlerts,
} from "./engine";

function runCase() {
  let stock = initialStock();
  for (const o of tc.orders) {
    const r = deductOrder(catalog, stock, o.items, o.mode);
    if (!r.ok) throw new Error(`Order ${o.order_id} rejected`);
    stock = r.stock;
  }
  return stock;
}

describe("base costs match the official menu", () => {
  const prices = initialPrices();
  for (const p of catalog.products) {
    it(p.id, () => expect(round2(productCost(catalog, p.id, prices))).toBe(p.base_cost_bs));
  }
});

describe("official test case", () => {
  it("routes dishes to Kitchen and drinks to Bar", () => {
    const r = routeOrder(catalog, tc.orders[1].items);
    expect(r.Cocina?.map((i) => i.product_id)).toEqual(["PROD-01", "PROD-03"]);
    expect(r.Barra?.map((i) => i.product_id)).toEqual(["PROD-05"]);
  });

  it("takeaway order #102 uses 8 containers (1 per dish, none for drinks)", () => {
    expect(orderConsumption(catalog, tc.orders[1].items, tc.orders[1].mode)["INS-13"]).toBe(8);
    expect(orderConsumption(catalog, tc.orders[0].items, tc.orders[0].mode)["INS-13"]).toBeUndefined();
  });

  it("leaves the official final stock", () => {
    const stock = runCase();
    for (const [id, qty] of Object.entries(tc.expected.final_stock)) expect(stock[id]).toBeCloseTo(qty, 9);
  });

  it("fires alerts only for beef and orange", () => {
    expect(stockAlerts(catalog, runCase()).map((a) => a.supply_id)).toEqual(tc.expected.alerts);
  });

  it("recalculates cost and margin after the beef price rise", () => {
    const prices = { ...initialPrices(), [tc.price_update.supply_id]: tc.price_update.to_unit_price_bs };
    for (const [id, cost] of Object.entries(tc.expected.new_cost_bs)) {
      const c = productCost(catalog, id, prices);
      const price = catalog.products.find((p) => p.id === id)!.price_bs;
      expect(round2(c)).toBe(cost);
      expect(Math.round(marginPct(price, c) * 10) / 10).toBe(tc.expected.new_margin_pct[id as keyof typeof tc.expected.new_margin_pct]);
    }
  });

  it("totals 504 Bs in sales", () => {
    expect(tc.orders.reduce((s, o) => s + orderTotal(catalog, o.items), 0)).toBe(tc.expected.total_sales_bs);
  });

  it("rejects an order that would make stock negative, without changing stock", () => {
    const stock = initialStock();
    const r = deductOrder(catalog, stock, [{ product_id: "PROD-02", qty: 13 }], "Mesa 1"); // 2600 g beef > 2500 g
    expect(r.ok).toBe(false);
    expect(stock["INS-01"]).toBe(2500);
  });
});

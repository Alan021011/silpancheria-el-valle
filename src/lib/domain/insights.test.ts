import { describe, expect, it } from "vitest";
import { catalog, initialPrices, officialTestCase as tc, wasteData } from "./catalog";
import { priceImpact, wasteReport } from "./insights";

const start = initialPrices();
const beefUp = { ...start, "INS-01": tc.price_update.to_unit_price_bs };
const menu = Object.fromEntries(catalog.products.map((p) => [p.id, p.price_bs]));
const sold = tc.orders.flatMap((o) => o.items);

describe("waste in money", () => {
  const report = wasteReport(wasteData, start);

  it("values every logged loss at the supply price", () => {
    expect(report.rows).toHaveLength(wasteData.length);
    for (const row of report.rows) expect(row.value_bs).toBeCloseTo(row.qty_lost * start[row.supply_id], 9);
    expect(report.total_bs).toBeCloseTo(report.rows.reduce((s, r) => s + r.value_bs, 0), 9);
    expect(report.per_day_bs).toBeCloseTo(report.total_bs / report.days, 9);
  });

  it("ranks supplies by money lost and follows price changes", () => {
    const values = report.by_supply.map((s) => s.value_bs);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    const beef = (r: typeof report) => r.by_supply.find((s) => s.supply_id === "INS-01")!.value_bs;
    expect(beef(report)).toBeCloseTo(180 * 0.048, 9);
    expect(beef(wasteReport(wasteData, beefUp))).toBeCloseTo(180 * 0.056, 9);
  });
});

describe("supplier price impact (official case)", () => {
  const impact = priceImpact(catalog, start, beefUp, menu, sold);

  it("names the supply that changed and by how much", () => {
    expect(impact.supplies).toEqual([expect.objectContaining({ supply_id: "INS-01" })]);
    expect(impact.supplies[0].change_pct).toBeCloseTo(16.67, 2);
  });

  it("lists only the dishes with beef, with the official costs and margins", () => {
    expect(impact.products.map((p) => p.product_id)).toEqual(["PROD-01", "PROD-02", "PROD-03"]);
    expect(impact.products.map((p) => p.cost_now_bs.toFixed(2))).toEqual(["12.52", "17.00", "10.43"]);
    expect(impact.products.map((p) => p.margin_now_pct.toFixed(1))).toEqual(["55.3", "51.4", "52.6"]);
  });

  it("adds up the extra cost of what was sold", () => {
    // 10 classic x 1.12 Bs + 6 trancapecho x 0.88 Bs
    expect(impact.extra_cost_sold_bs).toBeCloseTo(16.48, 2);
  });

  it("gives the price that restores each original margin", () => {
    for (const p of impact.products) {
      expect((p.price_to_recover_bs - p.cost_now_bs) / p.price_to_recover_bs).toBeCloseTo(p.margin_before_pct / 100, 9);
    }
  });

  it("is empty while prices have not changed", () => {
    expect(priceImpact(catalog, start, start, menu, sold)).toEqual({ supplies: [], products: [], extra_cost_sold_bs: 0 });
  });
});

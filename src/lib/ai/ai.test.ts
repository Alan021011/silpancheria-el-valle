// Evidence for the AI module: the baseline, the guardrails and the fallback,
// all on the official test case. A fake planner stands in for the model.
import { describe, expect, it } from "vitest";
import { officialTestCase as tc } from "../domain/catalog";
import { createInitialState, updateSupplyPrice, type AppState } from "../state/state";
import { waiterOrder } from "../state/test-helpers";
import { buildFacts } from "./facts";
import { createRecommendation, type Planner } from "./recommend";
import { differingPurchases, evaluatePlan, formulaPlan, traditionalPlan } from "./rule";
import { validatePlan } from "./validate";

const NOW = "2026-11-28T12:30:00.000Z";

function caseState(): AppState {
  let s = updateSupplyPrice(createInitialState(), "INS-01", 0.056, NOW);
  for (const o of tc.orders) s = waiterOrder(s, o.items, o.mode).state;
  return s;
}

describe("facts", () => {
  it("reflect the live case state", () => {
    const f = buildFacts(caseState(), NOW);
    const beef = f.supplies.find((x) => x.supply_id === "INS-01")!;
    expect(beef.stock).toBe(440);
    expect(beef.used_today).toBe(2060);
    expect(beef.price_change_pct).toBeCloseTo(21.74, 2); // 46 -> 56 Bs/kg since the start of the month
    expect(beef.latest_change_pct).toBeCloseTo(16.67, 2); // 48 -> 56, the update of the case
    expect(f.days_observed).toEqual(["2026-11-27", "2026-11-28"]);
    expect(f.sales_today_bs).toBe(504);
  });
});

describe("traditional rule", () => {
  it("restocks only beef and orange back to their initial stock and keeps prices", () => {
    const s = caseState();
    const plan = traditionalPlan(buildFacts(s, NOW));
    expect(plan.purchases.map((p) => [p.supply_id, p.qty])).toEqual([
      ["INS-01", 2060],
      ["INS-11", 3000],
    ]);
    expect(plan.price_actions.every((a) => a.action === "keep")).toBe(true);
  });

  it("misses what tomorrow needs: beef, orange and potato end below minimum (potato is not even flagged today)", () => {
    const s = caseState();
    const f = buildFacts(s, NOW);
    const m = evaluatePlan(f, traditionalPlan(f), s.prices);
    expect(m.stockouts).toEqual([]);
    expect(m.below_min_after).toEqual(["INS-01", "INS-03", "INS-11"]);
  });
});

describe("forecast formula (second baseline, no AI)", () => {
  const s = caseState();
  const f = buildFacts(s, NOW);
  const plan = formulaPlan(f);
  const m = evaluatePlan(f, plan, s.prices);

  it("leaves nothing below minimum, which the traditional rule does not", () => {
    expect(plan.purchases.map((p) => p.supply_id)).toEqual(["INS-01", "INS-03", "INS-11"]);
    expect(m.below_min_after).toEqual([]);
    expect(m.purchase_cost_bs).toBeCloseTo(175.08, 1);
  });

  it("is reported next to every recommendation", async () => {
    const rec = await createRecommendation(s, NOW, null);
    expect(rec.formula!.metrics).toEqual(m);
  });

  it("counts the supplies another plan buys differently", () => {
    expect(differingPurchases(plan, plan)).toBe(0);
    expect(differingPurchases(plan, traditionalPlan(f))).toBeGreaterThan(0);
  });
});

describe("guardrails on model output", () => {
  const f = buildFacts(caseState(), NOW);

  it("drops invented supplies, products and bad quantities", () => {
    const { plan, warnings } = validatePlan(
      {
        summary: "x",
        purchases: [
          { supply_id: "INS-99", qty: 100, when: "hoy", reason: "" },
          { supply_id: "INS-01", qty: -5, when: "hoy", reason: "" },
          { supply_id: "INS-11", qty: 3600.4, when: "pronto", reason: "" },
        ],
        price_actions: [{ product_id: "PROD-77", action: "raise", new_price_bs: 99, reason: "" }],
      },
      f,
    );
    expect(plan.purchases).toEqual([expect.objectContaining({ supply_id: "INS-11", qty: 3600, when: "hoy", supplier_id: "PROV-06" })]);
    expect(plan.price_actions).toEqual([]);
    expect(warnings.length).toBe(5); // INS-99, bad qty, bad "when", PROD-77, beef not bought
  });

  it("recomputes cost from catalog prices instead of trusting the model", () => {
    const { plan } = validatePlan({ summary: "", purchases: [{ supply_id: "INS-01", qty: 1000, when: "hoy", reason: "" }], price_actions: [] }, f);
    expect(plan.purchases[0].est_cost_bs).toBeCloseTo(56, 9);
  });

  it("caps price raises at +20% in 0.50 Bs steps", () => {
    const { plan, warnings } = validatePlan(
      { summary: "", purchases: [], price_actions: [{ product_id: "PROD-01", action: "raise", new_price_bs: 50, reason: "" }] },
      f,
    );
    expect(plan.price_actions[0].new_price_bs).toBe(33.5); // 28 * 1.2 = 33.6 -> 33.50
    expect(warnings.some((w) => w.includes("limitada"))).toBe(true);
  });
});

describe("recommendation flow", () => {
  it("falls back to the rule, labeled, when no model is configured", async () => {
    const rec = await createRecommendation(caseState(), NOW, null);
    expect(rec.source).toBe("rule-fallback");
    expect(rec.ai).toBeNull();
    expect(rec.error).toMatch(/IA no configurada/);
  });

  it("falls back to the rule when the model fails", async () => {
    const failing: Planner = async () => {
      throw new Error("timeout");
    };
    const rec = await createRecommendation(caseState(), NOW, failing);
    expect(rec.source).toBe("rule-fallback");
    expect(rec.error).toMatch(/timeout/);
  });

  it("scores a forecast-aware plan better than the rule on the same case", async () => {
    // A plan that covers need + minimum, as the system prompt asks.
    const planner: Planner = async (f) => ({
      summary: "",
      confidence: "media",
      purchases: f.supplies
        .filter((s) => s.stock - s.need_next_day < s.min_stock)
        .map((s) => ({ supply_id: s.supply_id, qty: Math.ceil(s.need_next_day + s.min_stock - s.stock), when: "hoy", reason: "" })),
      price_actions: [{ product_id: "PROD-02", action: "raise", new_price_bs: 36, reason: "" }],
    });
    const rec = await createRecommendation(caseState(), NOW, planner);
    expect(rec.source).toBe("ai");
    expect(rec.ai_metrics!.below_min_after).toEqual([]);
    expect(rec.rule.metrics.below_min_after.length).toBe(3);
    expect(rec.ai_metrics!.avg_dish_margin_pct).toBeGreaterThan(rec.rule.metrics.avg_dish_margin_pct);
  });
});

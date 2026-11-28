// Traditional (non-AI) baseline and the metrics used to compare any plan.
import { catalog } from "../domain/catalog";
import { marginPct, productCost } from "../domain/engine";
import type { Quantities } from "../domain/types";
import type { Facts, Plan, PlanMetrics } from "./types";

export { differingPurchases } from "./compare";

/**
 * What a restaurant typically does by hand: when a supply drops below its
 * minimum, buy back up to the initial stock level. Menu prices stay the same.
 */
export function traditionalPlan(f: Facts): Plan {
  const purchases = f.supplies
    .filter((s) => s.stock < s.min_stock)
    .map((s) => {
      const qty = s.initial_stock - s.stock;
      return {
        supply_id: s.supply_id,
        qty,
        unit: s.unit,
        supplier_id: s.supplier_id,
        when: "hoy" as const,
        est_cost_bs: qty * s.unit_price_bs,
        reason: "Bajo el stock mínimo: reponer hasta el stock inicial.",
      };
    });
  return {
    purchases,
    price_actions: f.products.map((p) => ({ product_id: p.product_id, action: "keep" as const, new_price_bs: null, reason: "Regla tradicional: no cambiar precios." })),
    summary: "Reponer al stock inicial todo lo que está bajo el mínimo; mantener precios.",
  };
}

/**
 * Second baseline without AI: buy exactly what covers tomorrow's forecast plus
 * the minimum stock, and keep prices. It shows what the model adds beyond a formula.
 */
export function formulaPlan(f: Facts): Plan {
  const purchases = f.supplies.flatMap((s) => {
    const qty = Math.ceil(s.need_next_day + s.min_stock - s.stock - 1e-6);
    if (qty <= 0) return [];
    return [
      {
        supply_id: s.supply_id,
        qty,
        unit: s.unit,
        supplier_id: s.supplier_id,
        when: "hoy" as const,
        est_cost_bs: qty * s.unit_price_bs,
        reason: "Necesidad prevista + stock mínimo - stock actual.",
      },
    ];
  });
  return {
    purchases,
    price_actions: f.products.map((p) => ({ product_id: p.product_id, action: "keep" as const, new_price_bs: null, reason: "La fórmula no decide precios." })),
    summary: "Comprar lo que falta para cubrir mañana y terminar sobre el mínimo; mantener precios.",
  };
}

/** Scores a plan against next-day forecast need. Same function for rule and AI. */
export function evaluatePlan(f: Facts, plan: Plan, supplyPrices: Quantities): PlanMetrics {
  const bought: Record<string, number> = {};
  for (const p of plan.purchases) bought[p.supply_id] = (bought[p.supply_id] ?? 0) + p.qty;

  const stockouts: string[] = [];
  const belowMin: string[] = [];
  let overstock = 0;
  let cost = 0;
  for (const s of f.supplies) {
    const b = bought[s.supply_id] ?? 0;
    cost += b * s.unit_price_bs;
    const after = s.stock + b - s.need_next_day;
    if (after < 0) stockouts.push(s.supply_id);
    if (after < s.min_stock) belowMin.push(s.supply_id);
    const target = s.need_next_day + s.min_stock;
    const excess = Math.max(0, Math.min(b, s.stock + b - target));
    overstock += excess * s.unit_price_bs;
  }

  const dishes = catalog.products.filter((p) => p.category === "Platos");
  const avg =
    dishes.reduce((t, p) => {
      const action = plan.price_actions.find((a) => a.product_id === p.id);
      const current = f.products.find((x) => x.product_id === p.id)!.price_bs;
      const price = action?.action === "raise" && action.new_price_bs ? action.new_price_bs : current;
      return t + marginPct(price, productCost(catalog, p.id, supplyPrices));
    }, 0) / dishes.length;

  return { purchase_cost_bs: cost, stockouts, below_min_after: belowMin, overstock_bs: overstock, avg_dish_margin_pct: avg };
}

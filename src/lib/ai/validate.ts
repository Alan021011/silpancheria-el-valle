// Guardrails for model output: anything not grounded in the catalog is dropped
// or corrected, and every correction is reported to the admin as a warning.
import type { Facts, Plan, PriceAction, PurchaseLine, When } from "./types";

/** Maximum menu price increase the AI may propose in one step. */
export const MAX_RAISE = 0.2;
const WHENS: When[] = ["hoy", "mañana", "esta semana"];

export interface RawPlan {
  purchases: { supply_id: string; qty: number; when: string; reason: string }[];
  price_actions: { product_id: string; action: string; new_price_bs: number | null; reason: string }[];
  summary: string;
}

export function validatePlan(raw: RawPlan, f: Facts): { plan: Plan; warnings: string[] } {
  const warnings: string[] = [];
  const purchases: PurchaseLine[] = [];
  for (const p of raw.purchases) {
    const s = f.supplies.find((x) => x.supply_id === p.supply_id);
    if (!s) {
      warnings.push(`Compra descartada: insumo inexistente "${p.supply_id}".`);
      continue;
    }
    if (!Number.isFinite(p.qty) || p.qty <= 0) {
      warnings.push(`Compra descartada: cantidad inválida para ${s.supply_id}.`);
      continue;
    }
    const qty = s.unit === "unid" ? Math.ceil(p.qty) : Math.round(p.qty);
    const when = WHENS.includes(p.when as When) ? (p.when as When) : "hoy";
    if (when !== p.when) warnings.push(`Plazo "${p.when}" no válido para ${s.supply_id}; se usó "hoy".`);
    purchases.push({
      supply_id: s.supply_id,
      qty,
      unit: s.unit,
      supplier_id: s.supplier_id, // always the catalog supplier, never one the model names
      when,
      est_cost_bs: qty * s.unit_price_bs,
      reason: p.reason,
    });
  }

  const price_actions: PriceAction[] = [];
  for (const a of raw.price_actions) {
    const prod = f.products.find((x) => x.product_id === a.product_id);
    if (!prod) {
      warnings.push(`Ajuste de precio descartado: producto inexistente "${a.product_id}".`);
      continue;
    }
    if (a.action !== "raise") {
      price_actions.push({ product_id: prod.product_id, action: "keep", new_price_bs: null, reason: a.reason });
      continue;
    }
    const max = prod.price_bs * (1 + MAX_RAISE);
    const proposed = a.new_price_bs ?? NaN;
    if (!Number.isFinite(proposed) || proposed <= prod.price_bs) {
      warnings.push(`Subida de ${prod.product_id} descartada: el precio propuesto no es mayor al actual.`);
      price_actions.push({ product_id: prod.product_id, action: "keep", new_price_bs: null, reason: a.reason });
      continue;
    }
    // Menu prices go in 0.50 Bs steps, capped at +20%.
    let price = Math.round(Math.min(proposed, max) * 2) / 2;
    if (price > max) price -= 0.5;
    if (proposed > max) warnings.push(`Subida de ${prod.product_id} limitada a +${MAX_RAISE * 100}% (${price.toFixed(2)} Bs).`);
    if (price <= prod.price_bs) {
      price_actions.push({ product_id: prod.product_id, action: "keep", new_price_bs: null, reason: a.reason });
      continue;
    }
    price_actions.push({ product_id: prod.product_id, action: "raise", new_price_bs: price, reason: a.reason });
  }

  for (const s of f.supplies) {
    if (s.stock < s.min_stock && !purchases.some((p) => p.supply_id === s.supply_id)) {
      warnings.push(`La IA no propuso comprar ${s.name}, que está bajo el mínimo. Revísalo.`);
    }
  }

  return { plan: { purchases, price_actions, summary: raw.summary }, warnings };
}

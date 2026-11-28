// Comparison between two plans. Safe for the browser: types only.
import type { Plan } from "./types";

/** How many supplies a plan buys in a clearly different quantity (over 1%) from another. */
export function differingPurchases(a: Plan, b: Plan): number {
  const qty = (p: Plan, id: string) => p.purchases.filter((x) => x.supply_id === id).reduce((s, x) => s + x.qty, 0);
  const ids = new Set([...a.purchases, ...b.purchases].map((x) => x.supply_id));
  return [...ids].filter((id) => Math.abs(qty(a, id) - qty(b, id)) > 0.01 * Math.max(qty(a, id), qty(b, id))).length;
}

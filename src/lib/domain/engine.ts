// Deterministic business rules: routing, inventory deduction, cost and margin.
// No AI here on purpose: these numbers must be exact and reproducible.
import type { Area, Catalog, OrderItem, OrderMode, Quantities } from "./types";
import { TAKEAWAY } from "./types";

const EPS = 1e-9;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function product(c: Catalog, productId: string) {
  const p = c.products.find((x) => x.id === productId);
  if (!p) throw new Error(`Unknown product ${productId}`);
  return p;
}

/** Recipe cost of one unit at the given supply prices (full precision). */
export function productCost(c: Catalog, productId: string, prices: Quantities): number {
  const lines = c.recipes[productId];
  if (!lines) throw new Error(`No recipe for ${productId}`);
  return lines.reduce((sum, l) => sum + l.qty * prices[l.supply_id], 0);
}

/** Gross margin as a percentage of the sale price. */
export function marginPct(price: number, cost: number): number {
  return ((price - cost) / price) * 100;
}

export interface ProductEconomics {
  product_id: string;
  price_bs: number;
  cost_bs: number;
  margin_pct: number;
}

/** Sale price of a product, using an override map when the admin changed prices. */
export function salePrice(c: Catalog, productId: string, menuPrices?: Quantities): number {
  return menuPrices?.[productId] ?? product(c, productId).price_bs;
}

export function menuEconomics(c: Catalog, prices: Quantities, menuPrices?: Quantities): ProductEconomics[] {
  return c.products.map((p) => {
    const cost = productCost(c, p.id, prices);
    const price = salePrice(c, p.id, menuPrices);
    return { product_id: p.id, price_bs: price, cost_bs: cost, margin_pct: marginPct(price, cost) };
  });
}

export function isTakeaway(mode: OrderMode): boolean {
  return mode.trim().toLowerCase() === TAKEAWAY.toLowerCase();
}

/**
 * Supplies consumed by an order. Takeaway orders add one container per dish
 * (category "Platos"); drinks use none. This matches the official case
 * (order #102 = 8 containers).
 */
export function orderConsumption(c: Catalog, items: OrderItem[], mode: OrderMode): Quantities {
  const use: Quantities = {};
  const add = (id: string, q: number) => (use[id] = (use[id] ?? 0) + q);
  for (const it of items) {
    if (!Number.isInteger(it.qty) || it.qty <= 0) throw new Error(`Invalid quantity for ${it.product_id}`);
    const p = product(c, it.product_id);
    for (const l of c.recipes[p.id]) add(l.supply_id, l.qty * it.qty);
    if (isTakeaway(mode) && p.category === "Platos") add(c.takeaway.supply_id, c.takeaway.qty_per_dish * it.qty);
  }
  return use;
}

export function orderTotal(c: Catalog, items: OrderItem[], menuPrices?: Quantities): number {
  return items.reduce((s, it) => s + salePrice(c, it.product_id, menuPrices) * it.qty, 0);
}

/** Splits an order into the areas that must prepare it. */
export function routeOrder(c: Catalog, items: OrderItem[]): Partial<Record<Area, OrderItem[]>> {
  const out: Partial<Record<Area, OrderItem[]>> = {};
  for (const it of items) {
    const area = product(c, it.product_id).area;
    (out[area] ??= []).push(it);
  }
  return out;
}

export interface StockAlert {
  supply_id: string;
  stock: number;
  min_stock: number;
}

export function stockAlerts(c: Catalog, stock: Quantities): StockAlert[] {
  return c.supplies
    .filter((s) => stock[s.id] < s.min_stock - EPS)
    .map((s) => ({ supply_id: s.id, stock: stock[s.id], min_stock: s.min_stock }));
}

export interface Shortage {
  supply_id: string;
  needed: number;
  available: number;
}

export type DeductResult =
  | { ok: true; stock: Quantities; consumed: Quantities }
  | { ok: false; shortages: Shortage[] };

/** Deducts an order from stock. Rejects the whole order if any supply would go negative. */
export function deductOrder(c: Catalog, stock: Quantities, items: OrderItem[], mode: OrderMode): DeductResult {
  const consumed = orderConsumption(c, items, mode);
  const shortages = Object.entries(consumed)
    .filter(([id, q]) => (stock[id] ?? 0) + EPS < q)
    .map(([id, q]) => ({ supply_id: id, needed: q, available: stock[id] ?? 0 }));
  if (shortages.length) return { ok: false, shortages };
  const next = { ...stock };
  for (const [id, q] of Object.entries(consumed)) next[id] = next[id] - q;
  return { ok: true, stock: next, consumed };
}

/** Units of one product that the current stock can still cover. */
export function maxUnits(c: Catalog, stock: Quantities, productId: string): number {
  return Math.min(...c.recipes[productId].map((l) => Math.floor((stock[l.supply_id] + EPS) / l.qty)));
}

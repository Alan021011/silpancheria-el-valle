// What the owner needs to see: money lost to waste and what a supplier price
// change does to each dish. Plain arithmetic, no AI.
import type { StockMovement } from "../state/model";
import { marginPct, productCost } from "./engine";
import type { Catalog, OrderItem, Quantities, Unit, WasteRecord } from "./types";

/** Calendar day in the business's own time zone (the server's and the owner's). */
export const localDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA");

/** The official log plus the waste typed into the app. */
export function wasteLog(official: WasteRecord[], movements: StockMovement[], units: Record<string, Unit>): WasteRecord[] {
  return [
    ...official,
    ...movements
      .filter((m) => m.kind === "merma" && !m.voided_at)
      .map((m) => ({ id: m.id, date: localDay(m.at), supply_id: m.supply_id, qty_lost: m.qty, unit: units[m.supply_id], reason: m.reason ?? "" })),
  ];
}

export interface WasteRow extends WasteRecord {
  value_bs: number;
}

export interface WasteReport {
  rows: WasteRow[];
  total_bs: number;
  /** Distinct dates in the log. */
  days: number;
  per_day_bs: number;
  /** Largest loss first. */
  by_supply: { supply_id: string; value_bs: number }[];
}

/** Values each logged loss at the given supply prices (an assumption: today's price). */
export function wasteReport(log: WasteRecord[], prices: Quantities): WasteReport {
  const rows = log
    .map((w) => ({ ...w, value_bs: w.qty_lost * (prices[w.supply_id] ?? 0) }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const bySupply = new Map<string, number>();
  for (const r of rows) bySupply.set(r.supply_id, (bySupply.get(r.supply_id) ?? 0) + r.value_bs);
  const total = rows.reduce((s, r) => s + r.value_bs, 0);
  const days = new Set(rows.map((r) => r.date)).size;
  return {
    rows,
    total_bs: total,
    days,
    per_day_bs: days ? total / days : 0,
    by_supply: [...bySupply].map(([supply_id, value_bs]) => ({ supply_id, value_bs })).sort((a, b) => b.value_bs - a.value_bs),
  };
}

export interface ProductImpact {
  product_id: string;
  cost_before_bs: number;
  cost_now_bs: number;
  margin_before_pct: number;
  margin_now_pct: number;
  units_sold: number;
  /** What the units already sold cost more at the new prices. */
  extra_cost_sold_bs: number;
  /** Sale price that would give back the original margin percentage. */
  price_to_recover_bs: number;
}

export interface PriceImpact {
  supplies: { supply_id: string; from_bs: number; to_bs: number; change_pct: number }[];
  /** Only the products whose recipe cost changed. */
  products: ProductImpact[];
  extra_cost_sold_bs: number;
}

/** Compares current supply prices with the official starting prices. */
export function priceImpact(
  c: Catalog,
  startPrices: Quantities,
  prices: Quantities,
  menuPrices: Quantities,
  soldItems: OrderItem[],
): PriceImpact {
  const supplies = c.supplies
    .filter((s) => Math.abs(prices[s.id] - startPrices[s.id]) > 1e-12)
    .map((s) => ({
      supply_id: s.id,
      from_bs: startPrices[s.id],
      to_bs: prices[s.id],
      change_pct: ((prices[s.id] - startPrices[s.id]) / startPrices[s.id]) * 100,
    }));
  const products = c.products.flatMap((p) => {
    const before = productCost(c, p.id, startPrices);
    const now = productCost(c, p.id, prices);
    if (Math.abs(now - before) < 1e-9) return [];
    const marginBefore = marginPct(p.price_bs, before);
    const sold = soldItems.filter((i) => i.product_id === p.id).reduce((s, i) => s + i.qty, 0);
    return [
      {
        product_id: p.id,
        cost_before_bs: before,
        cost_now_bs: now,
        margin_before_pct: marginBefore,
        margin_now_pct: marginPct(menuPrices[p.id], now),
        units_sold: sold,
        extra_cost_sold_bs: (now - before) * sold,
        price_to_recover_bs: now / (1 - marginBefore / 100),
      },
    ];
  });
  return { supplies, products, extra_cost_sold_bs: products.reduce((s, p) => s + p.extra_cost_sold_bs, 0) };
}

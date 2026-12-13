// Deterministic features the AI reasons over. The model never computes these.
import { catalog, priceHistoryData, salesHistoryData, supplyUnits, TEST_CASE_ORDER_IDS, wasteData } from "../domain/catalog";
import { isTakeaway, marginPct, productCost } from "../domain/engine";
import { wasteLog } from "../domain/insights";
import type { AppState } from "../state/state";
import type { Facts } from "./types";

const day = (iso: string) => iso.slice(0, 10);

/**
 * Demand baseline: simple mean of units sold per observed service day
 * (brief's sales history, excluding the live test-case orders, plus today's
 * orders in the app). The dataset is tiny, so this is stated as an assumption.
 */
export function buildFacts(s: AppState, now: string): Facts {
  const units = new Map<string, Map<string, number>>(); // day -> product -> units
  const add = (d: string, p: string, q: number) => {
    const m = units.get(d) ?? new Map<string, number>();
    m.set(p, (m.get(p) ?? 0) + q);
    units.set(d, m);
  };
  let dishes = 0;
  let takeawayDishes = 0;
  const countMode = (productId: string, qty: number, mode: string) => {
    if (catalog.products.find((p) => p.id === productId)?.category !== "Platos") return;
    dishes += qty;
    if (isTakeaway(mode)) takeawayDishes += qty;
  };

  for (const r of salesHistoryData) {
    if (TEST_CASE_ORDER_IDS.has(r.order_id)) continue;
    add(r.datetime.slice(0, 10), r.product_id, r.qty);
    countMode(r.product_id, r.qty, r.mode);
  }
  const today = day(now);
  const confirmed = s.orders.filter((o) => o.status === "confirmed");
  // Saved orders may span several days, so each counts on the day it was made.
  const todays = confirmed.filter((o) => day(o.created_at) === today);
  for (const o of confirmed) for (const it of o.items) {
    add(day(o.created_at), it.product_id, it.qty);
    countMode(it.product_id, it.qty, o.mode);
  }
  const days = [...units.keys()].sort();
  const nDays = Math.max(days.length, 1);
  const forecast = Object.fromEntries(
    catalog.products.map((p) => [p.id, days.reduce((sum, d) => sum + (units.get(d)?.get(p.id) ?? 0), 0) / nDays]),
  );
  const takeawayShare = dishes ? takeawayDishes / dishes : 0;
  const forecastDishes = catalog.products.filter((p) => p.category === "Platos").reduce((s2, p) => s2 + forecast[p.id], 0);

  // Waste per day over the span covered by the waste log.
  const losses = wasteLog(wasteData, s.stockLog, supplyUnits);
  const wasteDays = new Set(losses.map((w) => w.date)).size || 1;

  const usedToday: Record<string, number> = {};
  for (const o of todays) for (const [id, q] of Object.entries(o.consumed)) usedToday[id] = (usedToday[id] ?? 0) + q;

  const supplies = catalog.supplies.map((sup) => {
    let need = 0;
    for (const p of catalog.products) {
      const line = catalog.recipes[p.id].find((l) => l.supply_id === sup.id);
      if (line) need += line.qty * forecast[p.id];
    }
    if (sup.id === catalog.takeaway.supply_id) need += forecastDishes * takeawayShare * catalog.takeaway.qty_per_dish;
    const wastePerDay = losses.filter((w) => w.supply_id === sup.id).reduce((t, w) => t + w.qty_lost, 0) / wasteDays;
    need += wastePerDay;
    const history = priceHistoryData.filter((h) => h.supply_id === sup.id).sort((a, b) => a.date.localeCompare(b.date));
    const first = history[0]?.unit_price_bs ?? sup.unit_cost_bs;
    const current = s.prices[sup.id];
    const latest = s.priceLog.filter((c) => c.supply_id === sup.id).at(-1);
    return {
      supply_id: sup.id,
      name: sup.name,
      unit: sup.unit,
      supplier_id: sup.supplier_id,
      stock: s.stock[sup.id],
      min_stock: sup.min_stock,
      initial_stock: sup.initial_stock,
      unit_price_bs: current,
      price_change_pct: ((current - first) / first) * 100,
      latest_change_pct: latest ? ((latest.to_bs - latest.from_bs) / latest.from_bs) * 100 : 0,
      used_today: usedToday[sup.id] ?? 0,
      waste_per_day: wastePerDay,
      need_next_day: need,
      days_of_cover: need > 0 ? s.stock[sup.id] / need : null,
    };
  });

  const products = catalog.products.map((p) => {
    const cost = productCost(catalog, p.id, s.prices);
    const price = s.menuPrices[p.id];
    return {
      product_id: p.id,
      name: p.name,
      price_bs: price,
      base_cost_bs: p.base_cost_bs,
      cost_bs: cost,
      base_margin_pct: marginPct(p.price_bs, p.base_cost_bs),
      margin_pct: marginPct(price, cost),
      forecast_next_day: forecast[p.id],
    };
  });

  return {
    generated_at: now,
    demand_method: "Promedio simple de unidades vendidas por día observado (historial del reto + pedidos de hoy). Merma diaria promedio del registro de mermas.",
    days_observed: days,
    takeaway_dish_share: takeawayShare,
    sales_today_bs: todays.reduce((t, o) => t + o.total_bs, 0),
    supplies,
    products,
  };
}

// Waits of one day, from the moments saved on each order and call.
import type { AppState, Settings } from "../state/model";
import { secondsBetween } from "../state/times";
import { localDay } from "./insights";

/** Kitchen and bar: order in -> ready. The rest is the waiter's, plus the whole wait. */
export const METRICS = ["cocina", "barra", "aprobar", "llamada", "recoger", "llevar", "mesa"] as const;
export type Metric = (typeof METRICS)[number];
export const WAITER_METRICS = ["aprobar", "llamada", "recoger", "llevar"] as const;

export interface Stat {
  count: number;
  avg: number;
  max: number;
  /** How many passed the limit set by the owner. */
  late: number;
}

interface Sample {
  metric: Metric;
  seconds: number;
  waiter: string | null;
  products: string[];
}

function samples(s: AppState, day: string): Sample[] {
  const list: Sample[] = [];
  const add = (metric: Metric, from: string | undefined, to: string | undefined, waiter: string | null, products: string[] = []) => {
    const seconds = secondsBetween(from, to);
    if (seconds !== null && localDay(from!) === day) list.push({ metric, seconds, waiter, products });
  };

  for (const o of s.orders.filter((o) => o.status === "confirmed")) {
    if (o.source === "client") add("aprobar", o.created_at, o.confirmed_at, o.waiter_id);
    for (const t of o.tickets) {
      add(t.area === "Cocina" ? "cocina" : "barra", o.confirmed_at, t.ready_at, o.waiter_id, t.items.map((i) => i.product_id));
      add("recoger", t.ready_at, t.picked_at, o.waiter_id);
      add("llevar", t.picked_at, t.delivered_at, o.waiter_id);
    }
    // The whole wait ends with the last ticket delivered.
    const delivered = o.tickets.map((t) => t.delivered_at);
    if (delivered.length && delivered.every(Boolean)) add("mesa", o.created_at, delivered.sort().at(-1), o.waiter_id);
  }
  for (const c of s.calls) add("llamada", c.created_at, c.accepted_at, s.sessions.find((x) => x.id === c.session_id)?.waiter_id ?? null);
  return list;
}

export function limitSeconds(metric: Metric, limits: Settings["limits"]): number {
  if (metric === "cocina" || metric === "barra") return limits[metric] * 60;
  return metric === "mesa" ? Infinity : limits.mesero * 60;
}

export function timeReport(s: AppState, day: string) {
  const all = samples(s, day);
  const stat = (list: Sample[]): Stat | null =>
    list.length
      ? {
          count: list.length,
          avg: Math.round(list.reduce((t, x) => t + x.seconds, 0) / list.length),
          max: Math.max(...list.map((x) => x.seconds)),
          late: list.filter((x) => x.seconds >= limitSeconds(x.metric, s.settings.limits)).length,
        }
      : null;
  const of = (metric: Metric) => all.filter((x) => x.metric === metric);

  return {
    totals: Object.fromEntries(METRICS.map((m) => [m, stat(of(m))])) as Record<Metric, Stat | null>,
    waiters: [...new Set(all.map((x) => x.waiter).filter((w): w is string => Boolean(w)))].map((id) => ({
      id,
      ...(Object.fromEntries(WAITER_METRICS.map((m) => [m, stat(of(m).filter((x) => x.waiter === id))])) as Record<(typeof WAITER_METRICS)[number], Stat | null>),
    })),
    /** Preparation of the tickets that carried each product. */
    dishes: [...new Set(all.flatMap((x) => x.products))].map((id) => ({ id, stat: stat(all.filter((x) => x.products.includes(id)))! })),
  };
}

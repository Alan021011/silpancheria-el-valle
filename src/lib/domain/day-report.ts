// The numbers of one business day. Plain arithmetic over the saved state.
import { cents, PAY_METHODS, type AppState, type PayMethod } from "../state/model";
import { productCost, round2 } from "./engine";
import { localDay } from "./insights";
import type { Catalog, Quantities } from "./types";

export interface DayReport {
  day: string;
  orders: number;
  sales_bs: number;
  /** Ingredients of what was sold, at today's supply prices (an estimate). */
  cost_bs: number;
  units: Quantities;
  consumed: Quantities;
  collected_bs: number;
  by_method: Record<PayMethod, number>;
  by_waiter: Record<string, number>;
  /** Approved and still unpaid, from any day. */
  pending_bs: number;
  voided: { id: string; total_bs: number; reason: string }[];
  purchases_bs: number;
  waste_bs: number;
}

const money = (values: number[]) => values.reduce((t, n) => t + cents(n), 0) / 100;

export function dayReport(c: Catalog, s: AppState, day: string): DayReport {
  const onDay = (iso: string) => localDay(iso) === day;
  const approved = s.orders.filter((o) => o.status === "confirmed");
  const orders = approved.filter((o) => onDay(o.created_at));
  const bills = s.bills.filter((b) => onDay(b.paid_at));
  const moves = s.stockLog.filter((m) => !m.voided_at && onDay(m.at));

  const units: Quantities = {};
  for (const o of orders) for (const i of o.items) units[i.product_id] = (units[i.product_id] ?? 0) + i.qty;
  const consumed: Quantities = {};
  for (const o of orders) for (const [id, q] of Object.entries(o.consumed)) consumed[id] = round2((consumed[id] ?? 0) + q);

  const payments = bills.flatMap((b) => b.payments);
  const by_method = Object.fromEntries(PAY_METHODS.map((m) => [m, money(payments.filter((p) => p.method === m).map((p) => p.amount_bs))])) as Record<
    PayMethod,
    number
  >;
  const by_waiter: Record<string, number> = {};
  for (const b of bills) if (b.waiter_id) by_waiter[b.waiter_id] = money([by_waiter[b.waiter_id] ?? 0, b.total_bs]);

  return {
    day,
    orders: orders.length,
    sales_bs: money(orders.map((o) => o.total_bs)),
    cost_bs: round2(Object.entries(units).reduce((t, [id, q]) => t + productCost(c, id, s.prices) * q, 0)),
    units,
    consumed,
    collected_bs: money(bills.map((b) => b.total_bs)),
    by_method,
    by_waiter,
    pending_bs: money(approved.filter((o) => !o.bill_id).map((o) => o.total_bs)),
    voided: s.orders
      .filter((o) => o.cancelled_at && onDay(o.cancelled_at))
      .map((o) => ({ id: o.id, total_bs: o.total_bs, reason: o.cancel_reason ?? "" })),
    purchases_bs: money(moves.filter((m) => m.kind === "compra").map((m) => m.value_bs)),
    waste_bs: money(moves.filter((m) => m.kind === "merma").map((m) => m.value_bs)),
  };
}

// Shared fixtures for the state tests.
import { createInitialState } from "./initial";
import type { AppState } from "./model";
import { placeOrder } from "./orders";
import { openTable } from "./tables";
import { advanceTicket, deliverTicket } from "./orders";
import type { OrderItem, OrderMode } from "../domain/types";

export const NOW = "2026-11-28T12:00:00.000Z";

export const secrets = (table = 3) => ({ code: String(1000 + table), token: `tok-${table}` });

export const openAt = (table = 3, s: AppState = createInitialState()) => openTable(s, { table, ...secrets(table) }, NOW);

/** Waiter order on any table, opening the visit when needed. */
export function waiterOrder(s: AppState, items: OrderItem[], mode: OrderMode, waiterId: string | null = "carlos") {
  const table = Number(/\d+/.exec(mode)?.[0] ?? 0);
  return placeOrder(s, items, mode, NOW, { visit: secrets(table), waiterId });
}

/** Kitchen/bar finish every ticket of an order and the waiter delivers it. */
export function serve(s: AppState, orderId: string): AppState {
  for (const t of s.orders.find((o) => o.id === orderId)!.tickets) {
    s = advanceTicket(advanceTicket(s, orderId, t.area, NOW), orderId, t.area, NOW);
    s = deliverTicket(deliverTicket(s, orderId, t.area, NOW), orderId, t.area, NOW);
  }
  return s;
}

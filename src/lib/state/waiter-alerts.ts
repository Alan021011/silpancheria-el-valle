// What needs the waiter's attention, from their cut-down state. Safe for the
// browser: no catalog, no costs.
import type { Area } from "../domain/types";
import type { AppState, Order } from "./model";

/** Orders the owner voided that this waiter has not acknowledged. */
export const voidedOrders = (orders: Order[]) => orders.filter((o) => o.cancelled_at && !o.waiter_seen_cancel);

/** Kitchen and bar tickets waiting to be taken to the table. */
export const readyTickets = (orders: Order[]) =>
  orders
    .filter((o) => o.status === "confirmed")
    .flatMap((o) => o.tickets.filter((t) => t.status === "Listo" && t.delivery !== "entregado").map((t) => ({ ...t, order: o })));

/**
 * One key per thing that just asked for the waiter: an order to approve, a call,
 * a ticket ready to pick up or a voided order. A key not seen before rings.
 */
export function alertKeys(view: Pick<AppState, "orders" | "calls">): string[] {
  return [
    ...view.orders.filter((o) => o.status === "pending").map((o) => `pedido:${o.id}`),
    ...view.calls.filter((c) => c.status === "pending").map((c) => `llamada:${c.id}`),
    ...readyTickets(view.orders)
      .filter((t) => t.delivery === null)
      .map((t) => `listo:${t.order.id}:${t.area}`),
    ...voidedOrders(view.orders).map((o) => `anulado:${o.id}`),
  ];
}

/** What makes a kitchen or bar board ring: a new ticket, or a voided one still unseen. */
export const boardKeys = (orders: Order[], area: Area) =>
  orders.flatMap((o) =>
    o.tickets
      .filter((t) => t.area === area)
      .flatMap((t) => {
        if (o.status === "confirmed" && t.status === "Pendiente") return [`nuevo:${o.id}`];
        return o.cancelled_at && !t.cancel_seen ? [`anulado:${o.id}`] : [];
      }),
  );

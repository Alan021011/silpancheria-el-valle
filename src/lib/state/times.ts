// How long each step is taking. Safe for the browser: no catalog, no costs.
import type { Order, Ticket } from "./model";

export function secondsBetween(from: string | undefined, to: string | number | undefined): number | null {
  if (!from || to === undefined) return null;
  return Math.max(0, Math.round(((typeof to === "number" ? to : Date.parse(to)) - Date.parse(from)) / 1000));
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Who a ticket is waiting for right now, and since when. */
export function ticketWait(order: Order, t: Ticket): { since: string | undefined; on: "cocina" | "barra" | "mesero" } | null {
  if (order.status !== "confirmed" || t.delivery === "entregado") return null;
  if (t.status !== "Listo") return { since: order.confirmed_at, on: t.area === "Cocina" ? "cocina" : "barra" };
  return { since: t.delivery === "en_camino" ? t.picked_at : t.ready_at, on: "mesero" };
}

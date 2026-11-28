// Steps the diner follows. Safe for the browser: types only.
import type { TicketStatus } from "../domain/types";
import type { Delivery } from "./model";

export const TIMELINE_STEPS = ["sent", "confirmed", "preparing", "ready", "on_the_way", "delivered"] as const;
export type TimelineStep = (typeof TIMELINE_STEPS)[number];

/** Furthest step reached by one area's ticket of a confirmed order. */
export function ticketStep(t: { status: TicketStatus; delivery: Delivery | null }): TimelineStep {
  if (t.delivery === "entregado") return "delivered";
  if (t.delivery === "en_camino") return "on_the_way";
  if (t.status === "Listo") return "ready";
  return t.status === "En preparación" ? "preparing" : "confirmed";
}

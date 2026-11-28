// What a waiter most needs to know about a table, most urgent first.
import type { AppState } from "./model";
import { openVisit } from "./tables";

export type TableStatus = "free" | "open" | "to_confirm" | "cooking" | "ready" | "served" | "help" | "bill";

export function tableStatus(s: AppState, table: number): TableStatus {
  const visit = openVisit(s, table);
  if (!visit) return "free";
  const call = s.calls.find((c) => c.session_id === visit.id && c.status !== "done");
  if (call) return call.reason === "cuenta" ? "bill" : "help";
  const orders = s.orders.filter((o) => o.session_id === visit.id);
  if (orders.some((o) => o.status === "pending")) return "to_confirm";
  const open = orders.filter((o) => o.status === "confirmed").flatMap((o) => o.tickets).filter((t) => t.delivery !== "entregado");
  if (open.some((t) => t.status === "Listo")) return "ready";
  if (open.length) return "cooking";
  return orders.some((o) => o.status === "confirmed") ? "served" : "open";
}

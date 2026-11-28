// What a client's phone is allowed to see: its own visit and the public menu.
// Never costs, stock levels, other tables, codes or recommendations.
import { catalog } from "../domain/catalog";
import { maxUnits } from "../domain/engine";
import type { Area, Category, OrderItem, TicketStatus } from "../domain/types";
import { requireSession, type AppState, type CallReason, type Delivery, type OrderStatus, type WaiterCall } from "./state";

export interface ClientProduct {
  id: string;
  category: Category;
  area: Area;
  price_bs: number;
  /** Units the current stock can still cover; 0 means sold out. */
  available: number;
}

export interface ClientOrder {
  id: string;
  items: OrderItem[];
  total_bs: number;
  status: OrderStatus;
  by_waiter: boolean;
  reject_reason?: string;
  tickets: { area: Area; items: OrderItem[]; status: TicketStatus; delivery: Delivery | null }[];
  created_at: string;
}

export interface ClientView {
  table: number;
  waiter: string;
  menu: ClientProduct[];
  orders: ClientOrder[];
  /** Sum of confirmed orders of this visit. */
  total_bs: number;
  call: { reason: CallReason; status: WaiterCall["status"] } | null;
}

export function clientView(s: AppState, token: string): ClientView {
  const session = requireSession(s, token);
  const orders = s.orders.filter((o) => o.session_id === session.id);
  const call = s.calls.find((c) => c.session_id === session.id && c.status !== "done");
  return {
    table: session.table,
    waiter: session.waiter,
    menu: catalog.products.map((p) => ({
      id: p.id,
      category: p.category,
      area: p.area,
      price_bs: s.menuPrices[p.id],
      available: maxUnits(catalog, s.stock, p.id),
    })),
    orders: orders.map((o) => ({
      id: o.id,
      items: o.items,
      total_bs: o.total_bs,
      status: o.status,
      by_waiter: o.source === "waiter",
      reject_reason: o.reject_reason,
      tickets: o.tickets.map(({ area, items, status, delivery }) => ({ area, items, status, delivery })),
      created_at: o.created_at,
    })),
    total_bs: orders.filter((o) => o.status === "confirmed").reduce((t, o) => t + o.total_bs, 0),
    call: call ? { reason: call.reason, status: call.status } : null,
  };
}

export const TIMELINE_STEPS = ["sent", "confirmed", "preparing", "ready", "on_the_way", "delivered"] as const;
export type TimelineStep = (typeof TIMELINE_STEPS)[number];

/** Furthest step reached by one area's ticket of a confirmed order. */
export function ticketStep(t: { status: TicketStatus; delivery: Delivery | null }): TimelineStep {
  if (t.delivery === "entregado") return "delivered";
  if (t.delivery === "en_camino") return "on_the_way";
  if (t.status === "Listo") return "ready";
  return t.status === "En preparación" ? "preparing" : "confirmed";
}

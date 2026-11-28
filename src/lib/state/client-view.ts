// What a client's phone is allowed to see: its own visit and the public menu.
// Never costs, stock levels, other tables, codes or recommendations.
import { catalog } from "../domain/catalog";
import { maxUnits } from "../domain/engine";
import type { Area, Category, OrderItem, TicketStatus } from "../domain/types";
import { billLines, linesTotal } from "./billing";
import type { AppState, Bill, BillLine, CallReason, Delivery, OrderStatus, RejectReason, TableSession, WaiterCall } from "./model";
import { requireSession } from "./tables";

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
  notes: string;
  status: OrderStatus;
  by_waiter: boolean;
  verifying: boolean;
  edited_by_waiter: boolean;
  reject_reason?: RejectReason;
  tickets: { area: Area; items: OrderItem[]; status: TicketStatus; delivery: Delivery | null }[];
  created_at: string;
}

/** The settled account shown after paying. */
export type ClientReceipt = Pick<Bill, "id" | "lines" | "total_bs" | "paid_at"> & {
  payments: { method: Bill["payments"][number]["method"]; amount_bs: number }[];
};

export interface ClientView {
  table: number;
  waiter: string;
  menu: ClientProduct[];
  orders: ClientOrder[];
  /** Confirmed orders of this visit, merged into one account. */
  account: { lines: BillLine[]; total_bs: number };
  call: { reason: CallReason; status: WaiterCall["status"] } | null;
  /** Set once the visit is paid; the view is then read-only. */
  receipt: ClientReceipt | null;
}

/** A paid visit keeps read access to its own receipt, and nothing else. */
function paidView(s: AppState, session: TableSession): ClientView {
  const bill = s.bills.find((b) => b.id === session.bill_id)!;
  return {
    table: session.table,
    waiter: session.waiter,
    menu: [],
    orders: [],
    account: { lines: bill.lines, total_bs: bill.total_bs },
    call: null,
    receipt: {
      id: bill.id,
      lines: bill.lines,
      total_bs: bill.total_bs,
      paid_at: bill.paid_at,
      payments: bill.payments.map(({ method, amount_bs }) => ({ method, amount_bs })),
    },
  };
}

export function clientView(s: AppState, token: string): ClientView {
  const paid = token ? s.sessions.find((x) => x.token === token && x.bill_id) : undefined;
  if (paid) return paidView(s, paid);
  const session = requireSession(s, token);
  const orders = s.orders.filter((o) => o.session_id === session.id);
  const call = s.calls.find((c) => c.session_id === session.id && c.status !== "done");
  const lines = billLines(orders.filter((o) => o.status === "confirmed"));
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
      notes: o.notes,
      status: o.status,
      by_waiter: o.source === "waiter",
      verifying: o.verifying,
      edited_by_waiter: o.edited_by_waiter,
      reject_reason: o.reject_reason,
      tickets: o.tickets.map(({ area, items, status, delivery }) => ({ area, items, status, delivery })),
      created_at: o.created_at,
    })),
    account: { lines, total_bs: linesTotal(lines) },
    call: call ? { reason: call.reason, status: call.status } : null,
    receipt: null,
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

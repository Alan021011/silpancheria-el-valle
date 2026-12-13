// Shape of the app state. Stores only persist this object.
// Screens import from here, so this file must never import the catalog (costs).
import type { Recommendation } from "../ai/types";
import type { Area, OrderItem, OrderMode, Quantities, TicketStatus } from "../domain/types";

/** Bump when the shape changes, so an old saved file is not loaded. */
export const SCHEMA = 2;

/** Longest note a diner or waiter can attach to an order. */
export const MAX_NOTES = 140;

/** Longest reason of a waste entry. */
export const MAX_REASON = 140;

/** Delivery is the waiter's part, after the kitchen or bar marks a ticket ready. */
export type Delivery = "en_camino" | "entregado";

export interface Ticket {
  area: Area;
  items: OrderItem[];
  status: TicketStatus;
  delivery: Delivery | null;
  updated_at: string;
  /** When each step happened, to measure the waits. Missing in older records. */
  started_at?: string;
  ready_at?: string;
  picked_at?: string;
  delivered_at?: string;
  /** The area acknowledged that the order was voided. */
  cancel_seen?: boolean;
}

/** Client orders start "pending"; stock is only deducted once "confirmed". */
export type OrderStatus = "pending" | "confirmed" | "rejected" | "cancelled";
export type OrderSource = "client" | "waiter";
export const REJECT_REASONS = ["sin_stock", "duplicado", "mesa_vacia", "consulta"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export interface Order {
  id: string;
  mode: OrderMode;
  items: OrderItem[];
  /** Prices the diner was shown when the order was created. */
  unit_prices: Quantities;
  total_bs: number;
  /** Free text for the kitchen. It never changes the recipe deduction. */
  notes: string;
  status: OrderStatus;
  source: OrderSource;
  session_id: string | null;
  /** Waiter responsible for this order. */
  waiter_id: string | null;
  /** The waiter is checking the order at the table before deciding. */
  verifying: boolean;
  edited_by_waiter: boolean;
  reject_reason?: RejectReason;
  /** Set only when the owner voids an approved order (not when a diner cancels). */
  cancelled_at?: string;
  cancel_reason?: string;
  /** The waiter acknowledged that the order was voided. */
  waiter_seen_cancel?: boolean;
  /** Empty until the order is confirmed. */
  consumed: Quantities;
  tickets: Ticket[];
  bill_id: string | null;
  created_at: string;
  /** When it reached the kitchen or bar. */
  confirmed_at?: string;
}

/** One visit to a table. The client can only order while it is open. */
export interface TableSession {
  id: string;
  table: number;
  waiter_id: string;
  waiter: string;
  /** 4-digit code the waiter gives the client (or embeds in the QR). */
  code: string;
  /** Secret the client's phone receives after entering the code. */
  token: string;
  status: "open" | "closed";
  failed_attempts: number;
  bill_id: string | null;
  opened_at: string;
  closed_at?: string;
}

export const PAY_METHODS = ["efectivo", "qr", "tarjeta"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export interface Payment {
  method: PayMethod;
  amount_bs: number;
  /** Cash only. */
  received_bs?: number;
  change_bs?: number;
}

export interface BillLine {
  product_id: string;
  qty: number;
  unit_price_bs: number;
  subtotal_bs: number;
}

/** A settled account: a table visit or a takeaway order. Internal record, not a tax invoice. */
export interface Bill {
  id: string;
  kind: "mesa" | "llevar";
  table: number | null;
  session_id: string | null;
  waiter_id: string | null;
  order_ids: string[];
  lines: BillLine[];
  total_bs: number;
  payments: Payment[];
  paid_by: string;
  paid_at: string;
}

export type CallReason = "ayuda" | "cuenta";

export interface WaiterCall {
  id: string;
  session_id: string;
  table: number;
  reason: CallReason;
  /** How the diner says they will pay, when asking for the bill. */
  pay_with: PayMethod | null;
  status: "pending" | "on_way" | "done";
  created_at: string;
  /** When the waiter said they were going, and when they finished. */
  accepted_at?: string;
  done_at?: string;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string;
}

export interface PriceChange {
  supply_id: string;
  from_bs: number;
  to_bs: number;
  at: string;
}

export interface MenuPriceChange {
  product_id: string;
  from_bs: number;
  to_bs: number;
  at: string;
  recommendation_id: string;
}

/** A purchase received or a loss, typed in by the owner. Holds money, so admin only. */
export interface StockMovement {
  id: string;
  kind: "compra" | "merma";
  supply_id: string;
  /** g, ml or unid, always positive. */
  qty: number;
  /** Paid (purchase) or lost at the price of that moment (waste). */
  value_bs: number;
  reason?: string;
  at: string;
  /** A mistyped entry, undone by the owner. Kept so the history stays honest. */
  voided_at?: string;
}

/** What the owner adapts to their restaurant. Nothing here holds costs. */
export interface Settings {
  restaurant: string;
  tables: number;
  waiter_names: Record<string, string>;
  /** Sale prices typed by the owner; they survive a data reset. */
  menu_prices: Quantities;
  /** Minutes after which a wait is shown as late. */
  limits: { cocina: number; barra: number; mesero: number };
  /** Own dish photos: key -> upload time. */
  photos: Record<string, number>;
}

export interface AppState {
  schema: number;
  version: number;
  prices: Quantities;
  stock: Quantities;
  menuPrices: Quantities;
  priceLog: PriceChange[];
  stockLog: StockMovement[];
  menuPriceLog: MenuPriceChange[];
  orders: Order[];
  nextOrderNumber: number;
  recommendations: Recommendation[];
  /** Table number -> waiter id. */
  assignments: Record<number, string | null>;
  sessions: TableSession[];
  calls: WaiterCall[];
  nextCallNumber: number;
  bills: Bill[];
  audit: AuditEntry[];
  settings: Settings;
}

/** What /api/state returns: the state plus units still possible per product. */
export type StaffState = AppState & { available: Quantities };

export class DomainError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

/** Money is compared in cents to avoid floating point drift. */
export const cents = (bs: number) => Math.round(bs * 100);

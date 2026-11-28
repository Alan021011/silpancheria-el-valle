// Shape of the app state. Stores only persist this object.
import type { Recommendation } from "../ai/types";
import { initialPrices, initialStock, catalog } from "../domain/catalog";
import { defaultAssignments, TABLE_NUMBERS } from "../domain/staff";
import type { Area, OrderItem, OrderMode, Quantities, TicketStatus } from "../domain/types";

/** Bump when the shape changes, so an old saved file is not loaded. */
export const SCHEMA = 3;

/** Delivery is the waiter's part, after the kitchen or bar marks a ticket ready. */
export type Delivery = "en_camino" | "entregado";

export interface Ticket {
  area: Area;
  items: OrderItem[];
  status: TicketStatus;
  delivery: Delivery | null;
  /** When the ticket reached the kitchen or bar (order confirmation). */
  sent_at: string;
  updated_at: string;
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
  /** Empty until the order is confirmed. */
  consumed: Quantities;
  /** Supply cost of one unit at confirmation (includes the takeaway container). Admin only. */
  unit_costs: Quantities;
  tickets: Ticket[];
  bill_id: string | null;
  created_at: string;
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

export interface AppState {
  schema: number;
  version: number;
  prices: Quantities;
  stock: Quantities;
  menuPrices: Quantities;
  priceLog: PriceChange[];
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
}

export function createInitialState(): AppState {
  return {
    schema: SCHEMA,
    version: 0,
    prices: initialPrices(),
    stock: initialStock(),
    menuPrices: Object.fromEntries(catalog.products.map((p) => [p.id, p.price_bs])),
    priceLog: [],
    menuPriceLog: [],
    orders: [],
    nextOrderNumber: 101, // the brief's history ends at PED-100
    recommendations: [],
    assignments: Object.fromEntries(TABLE_NUMBERS.map((n) => [n, defaultAssignments[n] ?? null])),
    sessions: [],
    calls: [],
    nextCallNumber: 1,
    bills: [],
    audit: [],
  };
}

export class DomainError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

/** Money is compared in cents to avoid floating point drift. */
export const cents = (bs: number) => Math.round(bs * 100);

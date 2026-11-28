// App state and pure transitions. Stores (memory, Supabase) only persist this object.
import { catalog, initialPrices, initialStock } from "../domain/catalog";
import { deductOrder, orderTotal, routeOrder, type Shortage } from "../domain/engine";
import type { Area, OrderItem, OrderMode, Quantities, TicketStatus } from "../domain/types";
import type { Recommendation } from "../ai/types";

/** Delivery is the waiter's part, after the kitchen or bar marks a ticket ready. */
export type Delivery = "en_camino" | "entregado";

export interface Ticket {
  area: Area;
  items: OrderItem[];
  status: TicketStatus;
  delivery: Delivery | null;
  updated_at: string;
}

/** Client orders start "pending"; stock is only deducted once "confirmed". */
export type OrderStatus = "pending" | "confirmed" | "rejected" | "cancelled";
export type OrderSource = "client" | "waiter";

export interface Order {
  id: string;
  mode: OrderMode;
  items: OrderItem[];
  total_bs: number;
  status: OrderStatus;
  source: OrderSource;
  session_id: string | null;
  reject_reason?: string;
  /** Empty until the order is confirmed. */
  consumed: Quantities;
  tickets: Ticket[];
  created_at: string;
}

/** One visit to a table. The client can only order while it is open. */
export interface TableSession {
  id: string;
  table: number;
  waiter: string;
  /** 4-digit code the waiter gives the client (or embeds in the QR). */
  code: string;
  /** Secret the client's phone receives after entering the code. */
  token: string;
  status: "open" | "closed";
  failed_attempts: number;
  opened_at: string;
  closed_at?: string;
}

export type CallReason = "ayuda" | "cuenta";

export interface WaiterCall {
  id: string;
  session_id: string;
  table: number;
  reason: CallReason;
  status: "pending" | "on_way" | "done";
  created_at: string;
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
  version: number;
  prices: Quantities;
  stock: Quantities;
  menuPrices: Quantities;
  priceLog: PriceChange[];
  menuPriceLog: MenuPriceChange[];
  orders: Order[];
  nextOrderNumber: number;
  recommendations: Recommendation[];
  sessions: TableSession[];
  calls: WaiterCall[];
  nextCallNumber: number;
}

export function createInitialState(): AppState {
  return {
    version: 0,
    prices: initialPrices(),
    stock: initialStock(),
    menuPrices: Object.fromEntries(catalog.products.map((p) => [p.id, p.price_bs])),
    priceLog: [],
    menuPriceLog: [],
    orders: [],
    nextOrderNumber: 101, // the brief's history ends at PED-100
    recommendations: [],
    sessions: [],
    calls: [],
    nextCallNumber: 1,
  };
}

export class DomainError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

const STATUS_FLOW: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];

// ---------- Orders ----------

function checkItems(items: OrderItem[]) {
  if (!items.length) throw new DomainError("El pedido está vacío");
}

function ticketsFor(items: OrderItem[], now: string): Ticket[] {
  const routed = routeOrder(catalog, items);
  return (Object.keys(routed) as Area[]).map((area) => ({
    area,
    items: routed[area]!,
    status: "Pendiente",
    delivery: null,
    updated_at: now,
  }));
}

function deductOrThrow(stock: Quantities, items: OrderItem[], mode: OrderMode) {
  const r = deductOrder(catalog, stock, items, mode);
  if (!r.ok) throw new DomainError("Stock insuficiente", r.shortages satisfies Shortage[]);
  return r;
}

function newOrder(s: AppState, items: OrderItem[], mode: OrderMode, now: string): Order {
  return {
    id: `PED-${s.nextOrderNumber}`,
    mode,
    items,
    total_bs: orderTotal(catalog, items, s.menuPrices),
    status: "pending",
    source: "waiter",
    session_id: null,
    consumed: {},
    tickets: [],
    created_at: now,
  };
}

function appendOrder(s: AppState, order: Order, stock: Quantities = s.stock): AppState {
  return { ...s, version: s.version + 1, stock, orders: [...s.orders, order], nextOrderNumber: s.nextOrderNumber + 1 };
}

function patchOrder(s: AppState, id: string, patch: (o: Order) => Order): AppState {
  return { ...s, version: s.version + 1, orders: s.orders.map((o) => (o.id === id ? patch(o) : o)) };
}

function findOrder(s: AppState, id: string): Order {
  const o = s.orders.find((x) => x.id === id);
  if (!o) throw new DomainError("Pedido no encontrado");
  return o;
}

/** Order taken by the waiter: confirmed immediately, so stock is deducted now. */
export function placeOrder(s: AppState, items: OrderItem[], mode: OrderMode, now: string): { state: AppState; order: Order } {
  checkItems(items);
  if (!mode.trim()) throw new DomainError("Falta la mesa o la modalidad");
  const r = deductOrThrow(s.stock, items, mode);
  const visit = s.sessions.find((x) => x.status === "open" && `Mesa ${x.table}` === mode);
  const order: Order = {
    ...newOrder(s, items, mode, now),
    status: "confirmed",
    // Linked to the open visit so the client can follow it too.
    session_id: visit?.id ?? null,
    consumed: r.consumed,
    tickets: ticketsFor(items, now),
  };
  return { order, state: appendOrder(s, order, r.stock) };
}

/** Order sent from the client's phone. Waits for the waiter; stock is untouched. */
export function submitClientOrder(s: AppState, token: string, items: OrderItem[], now: string): { state: AppState; order: Order } {
  const session = requireSession(s, token);
  checkItems(items);
  const mode = `Mesa ${session.table}`;
  deductOrThrow(s.stock, items, mode); // dry run: reject what cannot be cooked
  if (s.orders.some((o) => o.session_id === session.id && o.status === "pending"))
    throw new DomainError("Ya tienes un pedido esperando confirmación");
  const order: Order = { ...newOrder(s, items, mode, now), source: "client", session_id: session.id };
  return { order, state: appendOrder(s, order) };
}

/** Waiter approval: re-checks stock, deducts it and sends tickets to kitchen and bar. */
export function confirmOrder(s: AppState, orderId: string, now: string): AppState {
  const order = findOrder(s, orderId);
  if (order.status !== "pending") throw new DomainError("El pedido ya no está pendiente");
  const r = deductOrThrow(s.stock, order.items, order.mode);
  const next = patchOrder(s, orderId, (o) => ({ ...o, status: "confirmed", consumed: r.consumed, tickets: ticketsFor(o.items, now) }));
  return { ...next, stock: r.stock };
}

export function rejectOrder(s: AppState, orderId: string, reason: string): AppState {
  if (findOrder(s, orderId).status !== "pending") throw new DomainError("El pedido ya no está pendiente");
  if (!reason.trim()) throw new DomainError("Indica el motivo del rechazo");
  return patchOrder(s, orderId, (o) => ({ ...o, status: "rejected", reject_reason: reason.trim().slice(0, 120) }));
}

/** The client may cancel only before the waiter confirms. */
export function cancelClientOrder(s: AppState, token: string, orderId: string): AppState {
  const session = requireSession(s, token);
  const order = findOrder(s, orderId);
  if (order.session_id !== session.id) throw new DomainError("Pedido no encontrado");
  if (order.status !== "pending") throw new DomainError("El pedido ya fue confirmado; habla con tu mesero");
  return patchOrder(s, orderId, (o) => ({ ...o, status: "cancelled" }));
}

// ---------- Tickets ----------

function findTicket(s: AppState, orderId: string, area: Area): Ticket {
  const ticket = s.orders.find((o) => o.id === orderId)?.tickets.find((t) => t.area === area);
  if (!ticket) throw new DomainError("Comanda no encontrada");
  return ticket;
}

function patchTicket(s: AppState, orderId: string, area: Area, patch: (t: Ticket) => Ticket): AppState {
  return patchOrder(s, orderId, (o) => ({ ...o, tickets: o.tickets.map((t) => (t.area === area ? patch(t) : t)) }));
}

/** Moves a ticket one step forward (Pendiente -> En preparación -> Listo). */
export function advanceTicket(s: AppState, orderId: string, area: Area, now: string): AppState {
  const i = STATUS_FLOW.indexOf(findTicket(s, orderId, area).status);
  if (i === STATUS_FLOW.length - 1) throw new DomainError("La comanda ya está lista");
  return patchTicket(s, orderId, area, (t) => ({ ...t, status: STATUS_FLOW[i + 1], updated_at: now }));
}

/** Waiter side: ready -> on the way -> delivered. */
export function deliverTicket(s: AppState, orderId: string, area: Area, now: string): AppState {
  const ticket = findTicket(s, orderId, area);
  if (ticket.status !== "Listo") throw new DomainError("La comanda todavía no está lista");
  if (ticket.delivery === "entregado") throw new DomainError("La comanda ya fue entregada");
  const next: Delivery = ticket.delivery === null ? "en_camino" : "entregado";
  return patchTicket(s, orderId, area, (t) => ({ ...t, delivery: next, updated_at: now }));
}

// ---------- Table visits ----------

export const MAX_CODE_ATTEMPTS = 8;

export function requireSession(s: AppState, token: string): TableSession {
  const session = s.sessions.find((x) => x.token === token && x.status === "open");
  if (!session) throw new DomainError("Esta mesa ya no está abierta. Pide ayuda a tu mesero.");
  return session;
}

function patchSession(s: AppState, id: string, patch: (x: TableSession) => TableSession): AppState {
  return { ...s, version: s.version + 1, sessions: s.sessions.map((x) => (x.id === id ? patch(x) : x)) };
}

/** Secrets are passed in so the transition stays pure and testable. */
export function openTable(
  s: AppState,
  input: { table: number; waiter: string; code: string; token: string },
  now: string,
): AppState {
  if (!Number.isInteger(input.table) || input.table < 1) throw new DomainError("Mesa inválida");
  if (!input.waiter.trim()) throw new DomainError("Falta el mesero");
  if (s.sessions.some((x) => x.table === input.table && x.status === "open")) throw new DomainError("La mesa ya está abierta");
  const session: TableSession = { id: `SES-${s.sessions.length + 1}`, ...input, status: "open", failed_attempts: 0, opened_at: now };
  return { ...s, version: s.version + 1, sessions: [...s.sessions, session] };
}

/** Issues a new code and unlocks the table. Phones already inside keep access. */
export function renewCode(s: AppState, sessionId: string, code: string): AppState {
  if (!s.sessions.some((x) => x.id === sessionId && x.status === "open")) throw new DomainError("La mesa no está abierta");
  return patchSession(s, sessionId, (x) => ({ ...x, code, failed_attempts: 0 }));
}

/**
 * Checks the code typed by a client. Wrong codes are returned, not thrown, so the
 * attempt counter is persisted; after MAX_CODE_ATTEMPTS the waiter renews the code.
 */
export function joinTable(s: AppState, table: number, code: string): { state: AppState; token: string | null; error?: string } {
  const session = s.sessions.find((x) => x.table === table && x.status === "open");
  if (!session) return { state: s, token: null, error: "La mesa no está abierta. Pide ayuda a tu mesero." };
  if (session.failed_attempts >= MAX_CODE_ATTEMPTS)
    return { state: s, token: null, error: "Demasiados intentos. Pide un código nuevo a tu mesero." };
  if (session.code !== code.trim())
    return {
      state: patchSession(s, session.id, (x) => ({ ...x, failed_attempts: x.failed_attempts + 1 })),
      token: null,
      error: "Código incorrecto",
    };
  return { state: s, token: session.token };
}

export function closeTable(s: AppState, sessionId: string, now: string): AppState {
  if (!s.sessions.some((x) => x.id === sessionId && x.status === "open")) throw new DomainError("La mesa no está abierta");
  const busy = s.orders.some(
    (o) =>
      o.session_id === sessionId &&
      (o.status === "pending" || (o.status === "confirmed" && o.tickets.some((t) => t.delivery !== "entregado"))),
  );
  if (busy) throw new DomainError("Hay pedidos sin confirmar o sin entregar en esta mesa");
  const closed = patchSession(s, sessionId, (x) => ({ ...x, status: "closed", closed_at: now }));
  return { ...closed, calls: closed.calls.map((c) => (c.session_id === sessionId ? { ...c, status: "done" } : c)) };
}

// ---------- Waiter calls ----------

export function callWaiter(s: AppState, token: string, reason: CallReason, now: string): AppState {
  const session = requireSession(s, token);
  if (reason !== "ayuda" && reason !== "cuenta") throw new DomainError("Motivo inválido");
  if (s.calls.some((c) => c.session_id === session.id && c.status !== "done")) throw new DomainError("Ya llamaste a tu mesero");
  const call: WaiterCall = {
    id: `LL-${s.nextCallNumber}`,
    session_id: session.id,
    table: session.table,
    reason,
    status: "pending",
    created_at: now,
  };
  return { ...s, version: s.version + 1, calls: [...s.calls, call], nextCallNumber: s.nextCallNumber + 1 };
}

/** pending -> on_way -> done */
export function advanceCall(s: AppState, callId: string): AppState {
  const call = s.calls.find((c) => c.id === callId);
  if (!call || call.status === "done") throw new DomainError("Llamada no encontrada");
  const next = call.status === "pending" ? "on_way" : "done";
  return { ...s, version: s.version + 1, calls: s.calls.map((c) => (c.id === callId ? { ...c, status: next } : c)) };
}

// ---------- Admin ----------

export function updateSupplyPrice(s: AppState, supplyId: string, unitPrice: number, now: string): AppState {
  if (!(supplyId in s.prices)) throw new DomainError("Insumo desconocido");
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new DomainError("Precio inválido");
  return {
    ...s,
    version: s.version + 1,
    prices: { ...s.prices, [supplyId]: unitPrice },
    priceLog: [...s.priceLog, { supply_id: supplyId, from_bs: s.prices[supplyId], to_bs: unitPrice, at: now }],
  };
}

export function addRecommendation(s: AppState, rec: Recommendation): AppState {
  return { ...s, version: s.version + 1, recommendations: [rec, ...s.recommendations] };
}

/**
 * Human-in-the-loop review. Approving applies the AI's menu price changes;
 * purchases stay as a list for the admin to place with the supplier.
 */
export function reviewRecommendation(s: AppState, id: string, decision: "approved" | "rejected", now: string): AppState {
  const rec = s.recommendations.find((r) => r.id === id);
  if (!rec) throw new DomainError("Recomendación no encontrada");
  if (rec.status !== "pending") throw new DomainError("La recomendación ya fue revisada");
  let menuPrices = s.menuPrices;
  let menuPriceLog = s.menuPriceLog;
  if (decision === "approved") {
    for (const pa of rec.ai?.price_actions ?? []) {
      if (pa.action !== "raise" || pa.new_price_bs === null) continue;
      menuPriceLog = [
        ...menuPriceLog,
        { product_id: pa.product_id, from_bs: menuPrices[pa.product_id], to_bs: pa.new_price_bs, at: now, recommendation_id: id },
      ];
      menuPrices = { ...menuPrices, [pa.product_id]: pa.new_price_bs };
    }
  }
  return {
    ...s,
    version: s.version + 1,
    menuPrices,
    menuPriceLog,
    recommendations: s.recommendations.map((r) => (r.id === id ? { ...r, status: decision, reviewed_at: now } : r)),
  };
}

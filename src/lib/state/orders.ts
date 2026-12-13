// Order lifecycle: client or waiter orders, verification, approval and tickets.
import { catalog } from "../domain/catalog";
import { deductOrder, isTakeaway, routeOrder, salePrice, type Shortage } from "../domain/engine";
import { SODA_ID } from "../domain/menu";
import { SODA_FLAVORS, TAKEAWAY, type Area, type OrderItem, type OrderMode, type Quantities, type TicketStatus } from "../domain/types";
import { DomainError, MAX_NOTES, REJECT_REASONS, type AppState, type Delivery, type Order, type RejectReason, type Ticket } from "./model";
import { openTable, openVisit, requireSession, type VisitSecrets } from "./tables";

const STATUS_FLOW: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];
export { MAX_NOTES };

/** Returns the table number of a dine-in mode, or null for takeaway. */
export function tableOfMode(mode: OrderMode, tables: number): number | null {
  if (isTakeaway(mode)) return null;
  const n = Number(/^Mesa (\d+)$/.exec(mode.trim())?.[1]);
  if (!Number.isInteger(n) || n < 1 || n > tables) throw new DomainError("Mesa inválida");
  return n;
}

const cleanNotes = (notes: string | undefined) => String(notes ?? "").trim().slice(0, MAX_NOTES);

/** Brands only exist for the soda, and cannot add up to more than its units. */
function checkFlavors({ product_id, qty, flavors }: OrderItem): OrderItem["flavors"] {
  if (flavors === undefined) return undefined;
  const entries = Object.entries(flavors ?? {});
  const valid = product_id === SODA_ID && entries.every(([f, n]) => (SODA_FLAVORS as readonly string[]).includes(f) && Number.isInteger(n) && n > 0);
  if (!valid || entries.reduce((s, [, n]) => s + n, 0) > qty) throw new DomainError("Marca de soda inválida");
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/** Validates what a phone sent and keeps only the fields an order item has. */
function checkItems(items: OrderItem[]): OrderItem[] {
  if (!items.length) throw new DomainError("El pedido está vacío");
  if (new Set(items.map((i) => i.product_id)).size !== items.length) throw new DomainError("Hay productos repetidos en el pedido");
  for (const i of items) {
    if (!catalog.products.some((p) => p.id === i.product_id)) throw new DomainError("Producto desconocido");
    if (!Number.isInteger(i.qty) || i.qty <= 0) throw new DomainError("Cantidad inválida");
  }
  return items.map((i) => {
    const flavors = checkFlavors(i);
    return flavors ? { product_id: i.product_id, qty: i.qty, flavors } : { product_id: i.product_id, qty: i.qty };
  });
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

/** Keeps the price already shown for a product; new products use the current menu. */
function priced(s: AppState, items: OrderItem[], previous: Quantities = {}) {
  const unit_prices: Quantities = {};
  for (const i of items) unit_prices[i.product_id] = previous[i.product_id] ?? salePrice(catalog, i.product_id, s.menuPrices);
  return { unit_prices, total_bs: items.reduce((t, i) => t + unit_prices[i.product_id] * i.qty, 0) };
}

function newOrder(s: AppState, items: OrderItem[], mode: OrderMode, notes: string, now: string): Order {
  return {
    id: `PED-${s.nextOrderNumber}`,
    mode,
    items,
    ...priced(s, items),
    notes,
    status: "pending",
    source: "waiter",
    session_id: null,
    waiter_id: null,
    verifying: false,
    edited_by_waiter: false,
    consumed: {},
    tickets: [],
    bill_id: null,
    created_at: now,
  };
}

function appendOrder(s: AppState, order: Order, stock: Quantities = s.stock): AppState {
  return { ...s, version: s.version + 1, stock, orders: [...s.orders, order], nextOrderNumber: s.nextOrderNumber + 1 };
}

export function patchOrder(s: AppState, id: string, patch: (o: Order) => Order): AppState {
  return { ...s, version: s.version + 1, orders: s.orders.map((o) => (o.id === id ? patch(o) : o)) };
}

export function findOrder(s: AppState, id: string): Order {
  const o = s.orders.find((x) => x.id === id);
  if (!o) throw new DomainError("Pedido no encontrado");
  return o;
}

function findPending(s: AppState, id: string): Order {
  const o = findOrder(s, id);
  if (o.status !== "pending") throw new DomainError("El pedido ya no está pendiente");
  return o;
}

export interface WaiterOrderOptions {
  notes?: string;
  /** Used to open the table when it has no visit yet, so the order is always billable. */
  visit?: VisitSecrets;
  /** Waiter who takes a takeaway order. */
  waiterId?: string | null;
}

/** Order taken by the waiter: confirmed immediately, so stock is deducted now. */
export function placeOrder(
  s: AppState,
  items: OrderItem[],
  mode: OrderMode,
  now: string,
  opts: WaiterOrderOptions = {},
): { state: AppState; order: Order } {
  items = checkItems(items);
  const table = tableOfMode(mode, s.settings.tables);
  const cleanMode = table === null ? TAKEAWAY : `Mesa ${table}`;
  const r = deductOrThrow(s.stock, items, cleanMode);

  let base = s;
  if (table !== null && !openVisit(s, table)) {
    if (!opts.visit) throw new DomainError("La mesa no está abierta");
    base = openTable(s, { table, ...opts.visit }, now);
  }
  const visit = table === null ? undefined : openVisit(base, table);
  const order: Order = {
    ...newOrder(base, items, cleanMode, cleanNotes(opts.notes), now),
    status: "confirmed",
    confirmed_at: now,
    session_id: visit?.id ?? null,
    waiter_id: visit?.waiter_id ?? opts.waiterId ?? null,
    consumed: r.consumed,
    tickets: ticketsFor(items, now),
  };
  return { order, state: appendOrder(base, order, r.stock) };
}

/** Order sent from the client's phone. Waits for the waiter; stock is untouched. */
export function submitClientOrder(
  s: AppState,
  token: string,
  items: OrderItem[],
  now: string,
  notes?: string,
): { state: AppState; order: Order } {
  const session = requireSession(s, token);
  items = checkItems(items);
  const mode = `Mesa ${session.table}`;
  deductOrThrow(s.stock, items, mode); // dry run: reject what cannot be cooked
  if (s.orders.some((o) => o.session_id === session.id && o.status === "pending"))
    throw new DomainError("Ya tienes un pedido esperando confirmación");
  const order: Order = {
    ...newOrder(s, items, mode, cleanNotes(notes), now),
    source: "client",
    session_id: session.id,
    waiter_id: session.waiter_id,
  };
  return { order, state: appendOrder(s, order) };
}

/** The waiter goes to the table before deciding; the client is told. */
export function verifyOrder(s: AppState, orderId: string): AppState {
  findPending(s, orderId);
  return patchOrder(s, orderId, (o) => ({ ...o, verifying: true }));
}

/** Corrections agreed at the table, only before approval. */
export function editPendingOrder(s: AppState, orderId: string, items: OrderItem[], notes: string): AppState {
  const order = findPending(s, orderId);
  items = checkItems(items);
  deductOrThrow(s.stock, items, order.mode);
  return patchOrder(s, orderId, (o) => ({
    ...o,
    items,
    ...priced(s, items, o.unit_prices),
    notes: cleanNotes(notes),
    edited_by_waiter: true,
  }));
}

/** Waiter approval: re-checks stock, deducts it and sends tickets to kitchen and bar. */
export function confirmOrder(s: AppState, orderId: string, now: string): AppState {
  const order = findPending(s, orderId);
  const r = deductOrThrow(s.stock, order.items, order.mode);
  const next = patchOrder(s, orderId, (o) => ({
    ...o,
    status: "confirmed",
    confirmed_at: now,
    verifying: false,
    consumed: r.consumed,
    tickets: ticketsFor(o.items, now),
  }));
  return { ...next, stock: r.stock };
}

export function rejectOrder(s: AppState, orderId: string, reason: RejectReason): AppState {
  findPending(s, orderId);
  if (!REJECT_REASONS.includes(reason)) throw new DomainError("Indica el motivo del rechazo");
  return patchOrder(s, orderId, (o) => ({ ...o, status: "rejected", verifying: false, reject_reason: reason }));
}

/** The client may cancel only before the waiter confirms. */
export function cancelClientOrder(s: AppState, token: string, orderId: string): AppState {
  const session = requireSession(s, token);
  const order = findOrder(s, orderId);
  if (order.session_id !== session.id) throw new DomainError("Pedido no encontrado");
  if (order.status !== "pending") throw new DomainError("El pedido ya fue confirmado; habla con tu mesero");
  return patchOrder(s, orderId, (o) => ({ ...o, status: "cancelled", verifying: false }));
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
  if (findOrder(s, orderId).status !== "confirmed") throw new DomainError("El pedido fue anulado");
  const i = STATUS_FLOW.indexOf(findTicket(s, orderId, area).status);
  if (i === STATUS_FLOW.length - 1) throw new DomainError("La comanda ya está lista");
  const status = STATUS_FLOW[i + 1];
  return patchTicket(s, orderId, area, (t) => ({ ...t, status, updated_at: now, [status === "Listo" ? "ready_at" : "started_at"]: now }));
}

/** Kitchen or bar: "seen", so the voided notice leaves their board. */
export function acknowledgeCancel(s: AppState, orderId: string, area: Area): AppState {
  findTicket(s, orderId, area);
  if (!findOrder(s, orderId).cancelled_at) throw new DomainError("El pedido no está anulado");
  return patchTicket(s, orderId, area, (t) => ({ ...t, cancel_seen: true }));
}

/** The waiter saw that one of their orders was voided. */
export function acknowledgeCancelByWaiter(s: AppState, orderId: string): AppState {
  if (!findOrder(s, orderId).cancelled_at) throw new DomainError("El pedido no está anulado");
  return patchOrder(s, orderId, (o) => ({ ...o, waiter_seen_cancel: true }));
}

/** Waiter side: ready -> on the way -> delivered. */
export function deliverTicket(s: AppState, orderId: string, area: Area, now: string): AppState {
  if (findOrder(s, orderId).status !== "confirmed") throw new DomainError("El pedido fue anulado");
  const ticket = findTicket(s, orderId, area);
  if (ticket.status !== "Listo") throw new DomainError("La comanda todavía no está lista");
  if (ticket.delivery === "entregado") throw new DomainError("La comanda ya fue entregada");
  const next: Delivery = ticket.delivery === null ? "en_camino" : "entregado";
  return patchTicket(s, orderId, area, (t) => ({ ...t, delivery: next, updated_at: now, [next === "en_camino" ? "picked_at" : "delivered_at"]: now }));
}

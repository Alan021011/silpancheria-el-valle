// App state and pure transitions. Stores (memory, Supabase) only persist this object.
import { catalog, initialPrices, initialStock } from "../domain/catalog";
import { deductOrder, orderTotal, routeOrder, type Shortage } from "../domain/engine";
import type { Area, OrderItem, OrderMode, Quantities, TicketStatus } from "../domain/types";
import type { Recommendation } from "../ai/types";

export interface Ticket {
  area: Area;
  items: OrderItem[];
  status: TicketStatus;
  updated_at: string;
}

export interface Order {
  id: string;
  mode: OrderMode;
  items: OrderItem[];
  total_bs: number;
  consumed: Quantities;
  tickets: Ticket[];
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
  };
}

export class DomainError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

const STATUS_FLOW: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];

export function placeOrder(s: AppState, items: OrderItem[], mode: OrderMode, now: string): { state: AppState; order: Order } {
  if (!items.length) throw new DomainError("El pedido está vacío");
  if (!mode.trim()) throw new DomainError("Falta la mesa o la modalidad");
  const r = deductOrder(catalog, s.stock, items, mode);
  if (!r.ok) throw new DomainError("Stock insuficiente", r.shortages satisfies Shortage[]);
  const routed = routeOrder(catalog, items);
  const order: Order = {
    id: `PED-${s.nextOrderNumber}`,
    mode,
    items,
    total_bs: orderTotal(catalog, items, s.menuPrices),
    consumed: r.consumed,
    tickets: (Object.keys(routed) as Area[]).map((area) => ({
      area,
      items: routed[area]!,
      status: "Pendiente",
      updated_at: now,
    })),
    created_at: now,
  };
  return {
    order,
    state: { ...s, version: s.version + 1, stock: r.stock, orders: [...s.orders, order], nextOrderNumber: s.nextOrderNumber + 1 },
  };
}

/** Moves a ticket one step forward (Pendiente -> En preparación -> Listo). */
export function advanceTicket(s: AppState, orderId: string, area: Area, now: string): AppState {
  const order = s.orders.find((o) => o.id === orderId);
  const ticket = order?.tickets.find((t) => t.area === area);
  if (!order || !ticket) throw new DomainError("Comanda no encontrada");
  const i = STATUS_FLOW.indexOf(ticket.status);
  if (i === STATUS_FLOW.length - 1) throw new DomainError("La comanda ya está lista");
  const orders = s.orders.map((o) =>
    o.id !== orderId
      ? o
      : { ...o, tickets: o.tickets.map((t) => (t.area === area ? { ...t, status: STATUS_FLOW[i + 1], updated_at: now } : t)) },
  );
  return { ...s, version: s.version + 1, orders };
}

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
      menuPriceLog = [...menuPriceLog, { product_id: pa.product_id, from_bs: menuPrices[pa.product_id], to_bs: pa.new_price_bs, at: now, recommendation_id: id }];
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

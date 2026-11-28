// Who is acting, and what each role may see or do. Pure functions, used by the
// server and by the screens.
import { demoWaiters } from "../domain/staff";
import { DomainError, type AppState } from "../state/model";

export type Role = "admin" | "waiter" | "kitchen";

export interface Actor {
  role: Role;
  /** Waiter id, or the role name for admin and kitchen. */
  id: string;
}

export const ADMIN: Actor = { role: "admin", id: "admin" };
export const KITCHEN: Actor = { role: "kitchen", id: "kitchen" };

export function waiterActor(id: string): Actor | null {
  return demoWaiters.some((w) => w.id === id) ? { role: "waiter", id } : null;
}

export class ForbiddenError extends DomainError {}

const deny = () => {
  throw new ForbiddenError("No tienes permiso para esta acción");
};

export function requireRole(actor: Actor, ...roles: Role[]) {
  if (!roles.includes(actor.role)) deny();
}

/** A waiter may only serve the tables assigned to them. */
export function requireTable(s: AppState, actor: Actor, table: number) {
  if (actor.role === "admin") return;
  if (actor.role !== "waiter" || s.assignments[table] !== actor.id) deny();
}

export function requireSessionAccess(s: AppState, actor: Actor, sessionId: string) {
  const session = s.sessions.find((x) => x.id === sessionId);
  if (!session) throw new DomainError("La mesa no está abierta");
  requireTable(s, actor, session.table);
}

/** Dine-in orders follow the table; takeaway orders follow the waiter who took them. */
export function requireOrderAccess(s: AppState, actor: Actor, orderId: string) {
  if (actor.role === "admin") return;
  const order = s.orders.find((o) => o.id === orderId);
  if (!order) throw new DomainError("Pedido no encontrado");
  if (actor.role !== "waiter") deny();
  const table = /^Mesa (\d+)$/.exec(order.mode)?.[1];
  if (table ? s.assignments[Number(table)] !== actor.id : order.waiter_id !== actor.id) deny();
}

/** The part of the state each role needs. Visit tokens never leave the server. */
export function staffView(s: AppState, actor: Actor): AppState {
  const noTokens = { ...s, sessions: s.sessions.map((x) => ({ ...x, token: "" })) };
  if (actor.role === "admin") return noTokens;

  const orders = s.orders.map((o) => ({ ...o, unit_costs: {} }));
  const hidden = { ...noTokens, orders, prices: {}, priceLog: [], menuPriceLog: [], recommendations: [], audit: [] };
  if (actor.role === "kitchen") {
    return { ...hidden, sessions: [], calls: [], bills: [], orders: orders.filter((o) => o.status === "confirmed") };
  }

  const tables = new Set(Object.entries(s.assignments).flatMap(([t, w]) => (w === actor.id ? [Number(t)] : [])));
  const sessions = hidden.sessions.filter((x) => (x.status === "open" ? tables.has(x.table) : x.waiter_id === actor.id));
  const visible = new Set(sessions.map((x) => x.id));
  return {
    ...hidden,
    sessions,
    orders: orders.filter((o) => (o.session_id ? visible.has(o.session_id) : o.waiter_id === actor.id)),
    calls: s.calls.filter((c) => visible.has(c.session_id)),
    bills: s.bills.filter((b) => b.waiter_id === actor.id),
  };
}

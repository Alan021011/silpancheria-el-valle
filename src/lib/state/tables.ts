// Table assignment, visits, client access and calls to the waiter.
import { demoWaiters, waiterName } from "../domain/staff";
import { DomainError, PAY_METHODS, type AppState, type CallReason, type PayMethod, type TableSession, type WaiterCall } from "./model";

export const MAX_CODE_ATTEMPTS = 8;

/** Secrets are generated on the server and passed in, so transitions stay pure. */
export interface VisitSecrets {
  code: string;
  token: string;
}

export const openVisit = (s: AppState, table: number) => s.sessions.find((x) => x.table === table && x.status === "open");

function checkTable(s: AppState, table: number) {
  if (!Number.isInteger(table) || table < 1 || table > s.settings.tables) throw new DomainError("Mesa inválida");
}

function checkSecrets({ code, token }: VisitSecrets) {
  if (!/^\d{4}$/.test(code) || !token) throw new DomainError("Credenciales de mesa inválidas");
}

export function patchSession(s: AppState, id: string, patch: (x: TableSession) => TableSession): AppState {
  return { ...s, version: s.version + 1, sessions: s.sessions.map((x) => (x.id === id ? patch(x) : x)) };
}

export function findOpenSession(s: AppState, sessionId: string): TableSession {
  const session = s.sessions.find((x) => x.id === sessionId && x.status === "open");
  if (!session) throw new DomainError("La mesa no está abierta");
  return session;
}

export function requireSession(s: AppState, token: string): TableSession {
  const session = token ? s.sessions.find((x) => x.token === token && x.status === "open") : undefined;
  if (!session) throw new DomainError("Esta mesa ya no está abierta. Pide ayuda a tu mesero.");
  return session;
}

/** Admin assigns a waiter. An open visit moves with the table, account included. */
export function assignTable(s: AppState, table: number, waiterId: string | null): AppState {
  checkTable(s, table);
  if (waiterId !== null && !demoWaiters.some((w) => w.id === waiterId)) throw new DomainError("Mesero desconocido");
  const visit = openVisit(s, table);
  if (visit && waiterId === null) throw new DomainError("No puedes dejar sin mesero una mesa abierta");
  return {
    ...s,
    version: s.version + 1,
    assignments: { ...s.assignments, [table]: waiterId },
    sessions: visit
      ? s.sessions.map((x) => (x.id === visit.id ? { ...x, waiter_id: waiterId!, waiter: waiterName(waiterId, s.settings.waiter_names) } : x))
      : s.sessions,
    orders: visit ? s.orders.map((o) => (o.session_id === visit.id ? { ...o, waiter_id: waiterId } : o)) : s.orders,
  };
}

export function openTable(s: AppState, input: VisitSecrets & { table: number }, now: string): AppState {
  checkTable(s, input.table);
  checkSecrets(input);
  if (openVisit(s, input.table)) throw new DomainError("La mesa ya está abierta");
  const waiterId = s.assignments[input.table];
  if (!waiterId) throw new DomainError("La mesa no tiene mesero asignado");
  const session: TableSession = {
    id: `SES-${s.sessions.length + 1}`,
    table: input.table,
    waiter_id: waiterId,
    waiter: waiterName(waiterId, s.settings.waiter_names),
    code: input.code,
    token: input.token,
    status: "open",
    failed_attempts: 0,
    bill_id: null,
    opened_at: now,
  };
  return { ...s, version: s.version + 1, sessions: [...s.sessions, session] };
}

/** New code and unlock. Phones already inside keep their access. */
export function renewCode(s: AppState, sessionId: string, code: string): AppState {
  findOpenSession(s, sessionId);
  return patchSession(s, sessionId, (x) => ({ ...x, code, failed_attempts: 0 }));
}

/** Disconnects every phone: new token and new code. Diners at the table must join again. */
export function resetAccess(s: AppState, sessionId: string, secrets: VisitSecrets): AppState {
  findOpenSession(s, sessionId);
  checkSecrets(secrets);
  return patchSession(s, sessionId, (x) => ({ ...x, ...secrets, failed_attempts: 0 }));
}

/**
 * Checks the code typed by a client. Wrong codes are returned, not thrown, so the
 * attempt counter is persisted; after MAX_CODE_ATTEMPTS the waiter renews the code.
 */
export function joinTable(s: AppState, table: number, code: string): { state: AppState; token: string | null; error?: string } {
  const session = openVisit(s, table);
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

/** Closes a visit that has nothing to charge. Visits with orders close by paying. */
export function closeTable(s: AppState, sessionId: string, now: string): AppState {
  findOpenSession(s, sessionId);
  const orders = s.orders.filter((o) => o.session_id === sessionId);
  if (orders.some((o) => o.status === "pending")) throw new DomainError("Hay pedidos sin confirmar en esta mesa");
  if (orders.some((o) => o.status === "confirmed" && !o.bill_id)) throw new DomainError("Cobra la cuenta antes de cerrar la mesa");
  const closed = patchSession(s, sessionId, (x) => ({ ...x, status: "closed", closed_at: now }));
  return { ...closed, calls: closed.calls.map((c) => (c.session_id === sessionId ? { ...c, status: "done" } : c)) };
}

export function callWaiter(s: AppState, token: string, reason: CallReason, now: string, payWith: PayMethod | null = null): AppState {
  const session = requireSession(s, token);
  if (reason !== "ayuda" && reason !== "cuenta") throw new DomainError("Motivo inválido");
  if (payWith !== null && !PAY_METHODS.includes(payWith)) throw new DomainError("Forma de pago inválida");
  if (s.calls.some((c) => c.session_id === session.id && c.status !== "done")) throw new DomainError("Ya llamaste a tu mesero");
  const call: WaiterCall = {
    id: `LL-${s.nextCallNumber}`,
    session_id: session.id,
    table: session.table,
    reason,
    pay_with: reason === "cuenta" ? payWith : null,
    status: "pending",
    created_at: now,
  };
  return { ...s, version: s.version + 1, calls: [...s.calls, call], nextCallNumber: s.nextCallNumber + 1 };
}

/** pending -> on_way -> done */
export function advanceCall(s: AppState, callId: string, now: string): AppState {
  const call = s.calls.find((c) => c.id === callId);
  if (!call || call.status === "done") throw new DomainError("Llamada no encontrada");
  const next = call.status === "pending" ? "on_way" : "done";
  const at = next === "on_way" ? { accepted_at: now } : { done_at: now };
  return { ...s, version: s.version + 1, calls: s.calls.map((c) => (c.id === callId ? { ...c, ...at, status: next } : c)) };
}

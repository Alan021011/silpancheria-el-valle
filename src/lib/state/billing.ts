// Accounts and payments. The app only records how the diner paid: it moves no
// money and stores no card data. The result is an internal record, not an invoice.
import { isTakeaway } from "../domain/engine";
import { cents, DomainError, PAY_METHODS, type AppState, type Bill, type BillLine, type Order, type Payment } from "./model";
import { findOrder } from "./orders";
import { findOpenSession } from "./tables";

export type BillTarget = { kind: "mesa"; session_id: string } | { kind: "llevar"; order_id: string };

export interface PaymentInput {
  method: Payment["method"];
  amount_bs: number;
  /** Cash only: what the diner handed over. */
  received_bs?: number;
  /** QR only: the waiter saw the money arrive in the bank app. */
  verified?: boolean;
}

/** Orders of one account merged by product and price. */
export function billLines(orders: Order[]): BillLine[] {
  const lines = new Map<string, BillLine>();
  for (const o of orders) {
    for (const i of o.items) {
      const unit = o.unit_prices[i.product_id];
      const key = `${i.product_id}@${cents(unit)}`;
      const line = lines.get(key) ?? { product_id: i.product_id, qty: 0, unit_price_bs: unit, subtotal_bs: 0 };
      line.qty += i.qty;
      line.subtotal_bs = line.qty * unit;
      lines.set(key, line);
    }
  }
  return [...lines.values()];
}

export const linesTotal = (lines: BillLine[]) => lines.reduce((t, l) => t + l.subtotal_bs, 0);

/** Validates the payment lines against the total and computes cash change. */
export function settlePayments(total: number, inputs: PaymentInput[]): Payment[] {
  if (!inputs.length) throw new DomainError("Falta la forma de pago");
  const payments = inputs.map((p): Payment => {
    if (!PAY_METHODS.includes(p.method)) throw new DomainError("Forma de pago inválida");
    const amount = Number(p.amount_bs);
    if (!Number.isFinite(amount) || cents(amount) <= 0) throw new DomainError("Monto inválido");
    if (p.method === "qr" && p.verified !== true) throw new DomainError("Confirma en el banco que el pago por QR llegó");
    if (p.method !== "efectivo") return { method: p.method, amount_bs: cents(amount) / 100 };
    const received = Number(p.received_bs ?? amount);
    if (!Number.isFinite(received) || cents(received) < cents(amount)) throw new DomainError("El efectivo recibido no alcanza");
    return { method: "efectivo", amount_bs: cents(amount) / 100, received_bs: cents(received) / 100, change_bs: (cents(received) - cents(amount)) / 100 };
  });
  const paid = payments.reduce((t, p) => t + cents(p.amount_bs), 0);
  if (paid !== cents(total)) {
    const diff = ((cents(total) - paid) / 100).toFixed(2);
    throw new DomainError(paid < cents(total) ? `Faltan ${diff} Bs por cobrar` : "Los pagos superan el total de la cuenta");
  }
  return payments;
}

function ordersToCharge(s: AppState, target: BillTarget): Order[] {
  if (target.kind === "llevar") {
    const o = findOrder(s, target.order_id);
    if (!isTakeaway(o.mode) || o.status !== "confirmed") throw new DomainError("Ese pedido no se puede cobrar");
    if (o.bill_id) throw new DomainError("El pedido ya fue cobrado");
    return [o];
  }
  findOpenSession(s, target.session_id);
  const orders = s.orders.filter((o) => o.session_id === target.session_id);
  if (orders.some((o) => o.status === "pending")) throw new DomainError("Hay pedidos sin confirmar en esta mesa");
  const confirmed = orders.filter((o) => o.status === "confirmed" && !o.bill_id);
  if (!confirmed.length) throw new DomainError("No hay nada que cobrar en esta mesa");
  if (confirmed.some((o) => o.tickets.some((t) => t.delivery !== "entregado")))
    throw new DomainError("Falta entregar pedidos antes de cobrar");
  return confirmed;
}

/** Charges an account in one step. A table visit closes when it is paid. */
export function payBill(
  s: AppState,
  target: BillTarget,
  inputs: PaymentInput[],
  paidBy: string,
  now: string,
): { state: AppState; bill: Bill } {
  const orders = ordersToCharge(s, target);
  const lines = billLines(orders);
  const total = cents(linesTotal(lines)) / 100;
  const session = target.kind === "mesa" ? findOpenSession(s, target.session_id) : null;
  const bill: Bill = {
    id: `CTA-${s.bills.length + 1}`,
    kind: target.kind,
    table: session?.table ?? null,
    session_id: session?.id ?? null,
    waiter_id: session?.waiter_id ?? orders[0].waiter_id,
    order_ids: orders.map((o) => o.id),
    lines,
    total_bs: total,
    payments: settlePayments(total, inputs),
    paid_by: paidBy,
    paid_at: now,
  };
  const charged = new Set(bill.order_ids);
  return {
    bill,
    state: {
      ...s,
      version: s.version + 1,
      bills: [...s.bills, bill],
      orders: s.orders.map((o) => (charged.has(o.id) ? { ...o, bill_id: bill.id } : o)),
      sessions: session
        ? s.sessions.map((x) => (x.id === session.id ? { ...x, status: "closed" as const, closed_at: now, bill_id: bill.id } : x))
        : s.sessions,
      calls: session ? s.calls.map((c) => (c.session_id === session.id ? { ...c, status: "done" as const } : c)) : s.calls,
    },
  };
}

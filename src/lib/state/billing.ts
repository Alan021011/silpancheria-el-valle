// Accounts and payments. The app only records how the diner paid: it moves no
// money and stores no card data. The result is an internal record, not an invoice.
import { isTakeaway } from "../domain/engine";
import { cents, DomainError, type AppState, type Bill, type Order } from "./model";
import { findOrder } from "./orders";
import { billLines, linesTotal, settlePayments, type BillTarget, type PaymentInput } from "./payments";
import { findOpenSession } from "./tables";

export { billLines, linesTotal, settlePayments, type BillTarget, type PaymentInput } from "./payments";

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

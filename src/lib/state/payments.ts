// Account lines and payment checks, shared by the pay screen and the server.
// Safe for the browser: no catalog, no costs.
import { cents, DomainError, PAY_METHODS, type BillLine, type Order, type Payment } from "./model";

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

// Stock movements typed in by the owner: purchases add to inventory and may
// change the supply price; waste takes from inventory. Pure transitions.
import { round2 } from "../domain/engine";
import { updateSupplyPrice } from "./admin";
import { DomainError, MAX_REASON, type AppState, type StockMovement } from "./model";
import { findOrder, patchOrder } from "./orders";

function requireQty(s: AppState, supplyId: string, qty: number) {
  if (!(supplyId in s.stock)) throw new DomainError("Insumo desconocido");
  if (!Number.isFinite(qty) || qty <= 0) throw new DomainError("Cantidad inválida");
}

function record(s: AppState, stock: number, move: Omit<StockMovement, "id">): AppState {
  const id = `MOV-${String(s.stockLog.length + 1).padStart(3, "0")}`;
  return {
    ...s,
    version: s.version + 1,
    stock: { ...s.stock, [move.supply_id]: round2(stock) },
    stockLog: [...s.stockLog, { id, ...move }],
  };
}

/**
 * Goods received. `totalBs` is what was paid; when given and it implies another
 * unit price, that becomes the supply price, so costs and margins follow.
 */
export function receivePurchase(s: AppState, input: { supply_id: string; qty: number; total_bs?: number }, now: string): AppState {
  const { supply_id, qty, total_bs } = input;
  requireQty(s, supply_id, qty);
  if (total_bs !== undefined && (!Number.isFinite(total_bs) || total_bs <= 0)) throw new DomainError("Total pagado inválido");

  const current = s.prices[supply_id];
  const unit = total_bs === undefined ? current : total_bs / qty;
  // Tolerance for floating point: the same price per kg is not a price change.
  const priced = Math.abs(unit - current) > current * 1e-6 ? updateSupplyPrice(s, supply_id, unit, now) : s;
  return record(priced, priced.stock[supply_id] + qty, {
    kind: "compra",
    supply_id,
    qty,
    value_bs: total_bs ?? qty * current,
    at: now,
  });
}

/** Food thrown away or lost. It leaves the inventory and is valued at today's price. */
export function logWaste(s: AppState, input: { supply_id: string; qty: number; reason: string }, now: string): AppState {
  const { supply_id, qty } = input;
  requireQty(s, supply_id, qty);
  const reason = input.reason.trim();
  if (!reason) throw new DomainError("Escribe el motivo de la merma");
  if (reason.length > MAX_REASON) throw new DomainError(`El motivo admite hasta ${MAX_REASON} caracteres`);
  if (qty > s.stock[supply_id]) throw new DomainError("La merma supera el stock actual");
  return record(s, s.stock[supply_id] - qty, {
    kind: "merma",
    supply_id,
    qty,
    value_bs: qty * s.prices[supply_id],
    reason,
    at: now,
  });
}

/**
 * Voids an approved order that has not been paid. The owner says whether the
 * ingredients go back to the shelf (nothing was cooked) or were lost, in which
 * case they stay deducted and show up as waste.
 */
export function cancelConfirmedOrder(
  s: AppState,
  orderId: string,
  input: { reason: string; return_stock: boolean },
  now: string,
): AppState {
  const order = findOrder(s, orderId);
  if (order.status !== "confirmed") throw new DomainError("Solo se anula un pedido aprobado");
  if (order.bill_id) throw new DomainError("El pedido ya fue cobrado");
  const reason = input.reason.trim();
  if (!reason) throw new DomainError("Escribe el motivo de la anulación");
  if (reason.length > MAX_REASON) throw new DomainError(`El motivo admite hasta ${MAX_REASON} caracteres`);
  if (typeof input.return_stock !== "boolean") throw new DomainError("Indica qué pasa con los insumos");

  let next = patchOrder(s, orderId, (o) => ({ ...o, status: "cancelled", cancelled_at: now, cancel_reason: reason }));
  for (const [supply_id, qty] of Object.entries(order.consumed)) {
    if (input.return_stock) {
      next = { ...next, stock: { ...next.stock, [supply_id]: round2(next.stock[supply_id] + qty) } };
    } else {
      // Already deducted when the order was approved: only record where it went.
      next = record(next, next.stock[supply_id], {
        kind: "merma",
        supply_id,
        qty,
        value_bs: qty * next.prices[supply_id],
        reason: `Anulado ${orderId}: ${reason}`.slice(0, MAX_REASON),
        at: now,
      });
    }
  }
  return next;
}

/**
 * Undoes a mistyped purchase or waste entry. Stock goes back, and if the
 * purchase had changed the supply price, that change is removed from the price
 * history: the next change then starts from the earlier price.
 */
export function voidMovement(s: AppState, movementId: string, now: string): AppState {
  const move = s.stockLog.find((m) => m.id === movementId);
  if (!move) throw new DomainError("Movimiento no encontrado");
  if (move.voided_at) throw new DomainError("Ese movimiento ya fue anulado");

  const { supply_id } = move;
  const stock = round2(s.stock[supply_id] + (move.kind === "compra" ? -move.qty : move.qty));
  if (stock < 0) throw new DomainError("Ya se usó parte de esa compra. Registra la diferencia como merma");

  let { prices, priceLog } = s;
  // A purchase and the price change it caused share the same timestamp.
  const i = move.kind === "compra" ? priceLog.findIndex((c) => c.supply_id === supply_id && c.at === move.at) : -1;
  if (i >= 0) {
    const gone = priceLog[i];
    const following = priceLog.slice(i + 1).find((c) => c.supply_id === supply_id);
    priceLog = priceLog.filter((c) => c !== gone).map((c) => (c === following ? { ...c, from_bs: gone.from_bs } : c));
    // Only when nothing changed the price afterwards does the current price go back.
    if (!following) prices = { ...prices, [supply_id]: gone.from_bs };
  }

  return {
    ...s,
    version: s.version + 1,
    stock: { ...s.stock, [supply_id]: stock },
    prices,
    priceLog,
    stockLog: s.stockLog.map((m) => (m.id === movementId ? { ...m, voided_at: now } : m)),
  };
}

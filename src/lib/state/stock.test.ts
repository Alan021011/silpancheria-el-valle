import { describe, expect, it } from "vitest";
import { ADMIN, KITCHEN, staffView, waiterActor } from "../auth/actor";
import { buildFacts } from "../ai/facts";
import { catalog, supplyUnits, wasteData } from "../domain/catalog";
import { productCost } from "../domain/engine";
import { wasteLog, wasteReport } from "../domain/insights";
import { createInitialState } from "./initial";
import { payBill } from "./billing";
import { acknowledgeCancel, advanceTicket, cancelClientOrder, submitClientOrder } from "./orders";
import { updateSupplyPrice } from "./admin";
import { cancelConfirmedOrder, logWaste, receivePurchase, voidMovement } from "./stock";
import { tableStatus } from "./table-status";
import { NOW, openAt, serve, waiterOrder } from "./test-helpers";

const BEEF = "INS-01";
const start = createInitialState();

describe("receiving a purchase", () => {
  it("adds the quantity and keeps the price when nothing about it changed", () => {
    const s = receivePurchase(start, { supply_id: BEEF, qty: 10_000, total_bs: 480 }, NOW);
    expect(s.stock[BEEF]).toBe(start.stock[BEEF] + 10_000);
    expect(s.priceLog).toEqual([]);
    expect(s.stockLog).toMatchObject([{ id: "MOV-001", kind: "compra", qty: 10_000, value_bs: 480 }]);
  });

  it("uses the price paid, so the dish cost follows", () => {
    const s = receivePurchase(start, { supply_id: BEEF, qty: 10_000, total_bs: 560 }, NOW);
    expect(s.prices[BEEF]).toBeCloseTo(0.056, 9);
    expect(s.priceLog).toMatchObject([{ supply_id: BEEF, from_bs: 0.048 }]);
    expect(productCost(catalog, "PROD-01", s.prices)).toBeGreaterThan(productCost(catalog, "PROD-01", start.prices));
  });

  it("values it at the current price when the total is left out", () => {
    const s = receivePurchase(start, { supply_id: BEEF, qty: 1000 }, NOW);
    expect(s.stockLog[0].value_bs).toBeCloseTo(48, 9);
    expect(s.priceLog).toEqual([]);
  });

  it("rejects bad input", () => {
    expect(() => receivePurchase(start, { supply_id: "INS-99", qty: 1 }, NOW)).toThrow("desconocido");
    expect(() => receivePurchase(start, { supply_id: BEEF, qty: 0 }, NOW)).toThrow("Cantidad");
    expect(() => receivePurchase(start, { supply_id: BEEF, qty: NaN }, NOW)).toThrow("Cantidad");
    expect(() => receivePurchase(start, { supply_id: BEEF, qty: 1, total_bs: -5 }, NOW)).toThrow("Total");
  });
});

describe("logging waste", () => {
  const waste = () => logWaste(start, { supply_id: BEEF, qty: 200, reason: "  Recorte  " }, NOW);

  it("takes it out of the inventory and values it", () => {
    const s = waste();
    expect(s.stock[BEEF]).toBe(start.stock[BEEF] - 200);
    expect(s.stockLog[0]).toMatchObject({ kind: "merma", reason: "Recorte" });
    expect(s.stockLog[0].value_bs).toBeCloseTo(9.6, 9);
  });

  it("joins the official log in the report and in the demand figures for the AI", () => {
    const s = waste();
    const log = wasteLog(wasteData, s.stockLog, supplyUnits);
    expect(log).toHaveLength(wasteData.length + 1);
    expect(wasteReport(log, s.prices).total_bs).toBeCloseTo(wasteReport(wasteData, s.prices).total_bs + 9.6, 9);
    const before = buildFacts(start, NOW).supplies.find((x) => x.supply_id === BEEF)!;
    const after = buildFacts(s, NOW).supplies.find((x) => x.supply_id === BEEF)!;
    expect(after.waste_per_day).not.toBeCloseTo(before.waste_per_day, 6);
  });

  it("needs a reason and cannot exceed the stock", () => {
    expect(() => logWaste(start, { supply_id: BEEF, qty: 1, reason: " " }, NOW)).toThrow("motivo");
    expect(() => logWaste(start, { supply_id: BEEF, qty: 1, reason: "x".repeat(141) }, NOW)).toThrow("140");
    expect(() => logWaste(start, { supply_id: BEEF, qty: start.stock[BEEF] + 1, reason: "x" }, NOW)).toThrow("supera");
  });

  it("keeps the values away from waiters and kitchen", () => {
    const s = waste();
    expect(staffView(s, ADMIN).stockLog).toHaveLength(1);
    expect(staffView(s, KITCHEN).stockLog).toEqual([]);
    expect(staffView(s, waiterActor("carlos")!).stockLog).toEqual([]);
  });
});

describe("voiding an approved order", () => {
  const placed = () => waiterOrder(openAt(3), [{ product_id: "PROD-01", qty: 2 }], "Mesa 3").state;
  const id = "PED-101";

  it("gives the ingredients back when nothing was cooked", () => {
    const s = cancelConfirmedOrder(placed(), id, { reason: "Pedido repetido", return_stock: true }, NOW);
    expect(s.stock).toEqual(start.stock);
    expect(s.stockLog).toEqual([]);
    expect(s.orders[0]).toMatchObject({ status: "cancelled", cancel_reason: "Pedido repetido", cancelled_at: NOW });
    expect(tableStatus(s, 3)).toBe("open");
  });

  it("keeps them deducted and records them as waste when it was already cooked", () => {
    const before = placed();
    const s = cancelConfirmedOrder(before, id, { reason: "Se cayó el plato", return_stock: false }, NOW);
    expect(s.stock).toEqual(before.stock);
    expect(s.stockLog).toHaveLength(Object.keys(before.orders[0].consumed).length);
    const beef = s.stockLog.find((m) => m.supply_id === BEEF)!;
    expect(beef).toMatchObject({ kind: "merma", qty: before.orders[0].consumed[BEEF], reason: "Anulado PED-101: Se cayó el plato" });
    expect(new Set(s.stockLog.map((m) => m.id)).size).toBe(s.stockLog.length);
  });

  it("needs a reason, an unpaid approved order and a choice about the stock", () => {
    const input = { reason: "x", return_stock: true };
    expect(() => cancelConfirmedOrder(placed(), id, { ...input, reason: " " }, NOW)).toThrow("motivo");
    expect(() => cancelConfirmedOrder(placed(), id, { ...input, return_stock: undefined as unknown as boolean }, NOW)).toThrow("insumos");
    const voided = cancelConfirmedOrder(placed(), id, input, NOW);
    expect(() => cancelConfirmedOrder(voided, id, input, NOW)).toThrow("aprobado");
    const pending = submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
    expect(() => cancelConfirmedOrder(pending, id, input, NOW)).toThrow("aprobado");
    const session = placed().sessions[0];
    const total = placed().orders[0].total_bs;
    const paid = payBill(serve(placed(), id), { kind: "mesa", session_id: session.id }, [{ method: "efectivo", amount_bs: total }], "carlos", NOW).state;
    expect(() => cancelConfirmedOrder(paid, id, input, NOW)).toThrow("cobrado");
  });

  it("stops the ticket and tells the kitchen until it is seen", () => {
    const s = cancelConfirmedOrder(placed(), id, { reason: "x", return_stock: true }, NOW);
    expect(() => advanceTicket(s, id, "Cocina", NOW)).toThrow("anulado");
    expect(staffView(s, KITCHEN).orders.map((o) => o.id)).toEqual([id]);
    expect(acknowledgeCancel(s, id, "Cocina").orders[0].tickets[0].cancel_seen).toBe(true);
    expect(() => acknowledgeCancel(placed(), id, "Cocina")).toThrow("no está anulado");
  });

  it("does not show the kitchen an order the diner cancelled before approval", () => {
    const sent = submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
    expect(staffView(cancelClientOrder(sent, "tok-3", id), KITCHEN).orders).toEqual([]);
  });
});

describe("undoing a mistyped movement", () => {
  const later = "2026-11-28T13:00:00.000Z";
  const buy = (s = start, total_bs = 560, at = NOW) => receivePurchase(s, { supply_id: BEEF, qty: 10_000, total_bs }, at);

  it("takes a purchase back, with the price it had set", () => {
    const s = voidMovement(buy(), "MOV-001", later);
    expect(s.stock[BEEF]).toBe(start.stock[BEEF]);
    expect(s.prices[BEEF]).toBe(start.prices[BEEF]);
    expect(s.priceLog).toEqual([]);
    expect(s.stockLog[0].voided_at).toBe(later);
  });

  it("keeps a newer price, and still ends at the original once both are undone", () => {
    const two = buy(buy(), 600, later);
    const first = voidMovement(two, "MOV-001", later);
    expect(first.prices[BEEF]).toBeCloseTo(0.06, 9);
    expect(first.priceLog).toMatchObject([{ from_bs: 0.048 }]);
    expect(voidMovement(first, "MOV-002", later).prices[BEEF]).toBe(0.048);

    const manual = updateSupplyPrice(buy(), BEEF, 0.05, later);
    expect(voidMovement(manual, "MOV-001", later).prices[BEEF]).toBe(0.05);
  });

  it("returns wasted food to the inventory and drops it from the report", () => {
    const wasted = logWaste(start, { supply_id: BEEF, qty: 200, reason: "x" }, NOW);
    const s = voidMovement(wasted, "MOV-001", later);
    expect(s.stock[BEEF]).toBe(start.stock[BEEF]);
    expect(wasteLog(wasteData, s.stockLog, supplyUnits)).toHaveLength(wasteData.length);
  });

  it("can undo the waste of a voided order that was not really cooked", () => {
    const placed = waiterOrder(openAt(3), [{ product_id: "PROD-01", qty: 1 }], "Mesa 3").state;
    const lost = cancelConfirmedOrder(placed, "PED-101", { reason: "x", return_stock: false }, NOW);
    const beef = lost.stockLog.find((m) => m.supply_id === BEEF)!;
    expect(voidMovement(lost, beef.id, later).stock[BEEF]).toBe(start.stock[BEEF]);
  });

  it("refuses twice, unknown ids and a purchase that was already used", () => {
    expect(() => voidMovement(voidMovement(buy(), "MOV-001", later), "MOV-001", later)).toThrow("ya fue anulado");
    expect(() => voidMovement(start, "MOV-009", later)).toThrow("no encontrado");
    const used = logWaste(buy(), { supply_id: BEEF, qty: start.stock[BEEF] + 1, reason: "x" }, NOW);
    expect(() => voidMovement(used, "MOV-001", later)).toThrow("Ya se usó");
  });
});

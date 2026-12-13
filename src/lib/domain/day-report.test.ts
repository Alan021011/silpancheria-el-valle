import { describe, expect, it } from "vitest";
import { payBill } from "../state/billing";
import { cancelConfirmedOrder, logWaste, receivePurchase, voidMovement } from "../state/stock";
import { openAt, serve, waiterOrder } from "../state/test-helpers";
import { catalog } from "./catalog";
import { dayReport } from "./day-report";

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();
const items = [{ product_id: "PROD-01", qty: 2 }];

describe("day close", () => {
  /** Day 12: one paid order. Day 13: one unpaid, one voided, a purchase and waste. */
  function twoDays() {
    let s = waiterOrder(openAt(3), items, "Mesa 3").state;
    s = { ...s, orders: s.orders.map((o) => ({ ...o, created_at: at(12, 21) })) };
    s = serve(s, "PED-101");
    const total = s.orders[0].total_bs;
    s = payBill(s, { kind: "mesa", session_id: s.sessions[0].id }, [{ method: "efectivo", amount_bs: total }], "carlos", at(12, 22)).state;
    for (const id of ["PED-102", "PED-103"]) {
      s = waiterOrder(openAt(1, s.sessions.some((x) => x.table === 1) ? { ...s, sessions: s.sessions.filter((x) => x.table !== 1) } : s), items, "Mesa 1").state;
      s = { ...s, orders: s.orders.map((o) => (o.id === id ? { ...o, created_at: at(13) } : o)) };
    }
    s = cancelConfirmedOrder(s, "PED-103", { reason: "Repetido", return_stock: true }, at(13));
    s = receivePurchase(s, { supply_id: "INS-02", qty: 1000, total_bs: 9 }, at(13));
    s = logWaste(s, { supply_id: "INS-02", qty: 100, reason: "x" }, at(13));
    return voidMovement(logWaste(s, { supply_id: "INS-02", qty: 500, reason: "error" }, at(13)), "MOV-003", at(13));
  }

  it("counts each day by itself, late evening included", () => {
    const s = twoDays();
    const first = dayReport(catalog, s, "2026-12-12");
    expect(first).toMatchObject({ orders: 1, units: { "PROD-01": 2 }, purchases_bs: 0, waste_bs: 0, voided: [] });
    expect(first.sales_bs).toBe(s.orders[0].total_bs);
    expect(first.collected_bs).toBe(first.sales_bs);
    expect(first.by_method).toEqual({ efectivo: first.sales_bs, qr: 0, tarjeta: 0 });
    expect(first.by_waiter).toEqual({ carlos: first.sales_bs });
    expect(first.cost_bs).toBeGreaterThan(0);
  });

  it("leaves voided orders and undone movements out, and keeps what is still unpaid", () => {
    const second = dayReport(catalog, twoDays(), "2026-12-13");
    expect(second).toMatchObject({ orders: 1, collected_bs: 0, purchases_bs: 9 });
    expect(second.voided).toEqual([{ id: "PED-103", total_bs: second.sales_bs, reason: "Repetido" }]);
    expect(second.pending_bs).toBe(second.sales_bs);
    expect(second.waste_bs).toBeCloseTo(0.9, 2);
  });
});

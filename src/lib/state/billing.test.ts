import { describe, expect, it } from "vitest";
import { payBill, settlePayments } from "./billing";
import { createInitialState } from "./initial";
import { submitClientOrder } from "./orders";
import { NOW, openAt, serve, waiterOrder } from "./test-helpers";
import { callWaiter, closeTable } from "./tables";

const table3 = { kind: "mesa" as const, session_id: "SES-1" };

/** Table 3 with two served orders: 6 silpanchos + 4 juices, then 2 sodas (224 Bs). */
function servedTable() {
  let s = waiterOrder(openAt(3), [{ product_id: "PROD-01", qty: 6 }, { product_id: "PROD-04", qty: 4 }], "Mesa 3").state;
  s = waiterOrder(s, [{ product_id: "PROD-05", qty: 2 }], "Mesa 3").state;
  return serve(serve(s, "PED-101"), "PED-102");
}

describe("payment lines", () => {
  it("computes cash change", () => {
    expect(settlePayments(208, [{ method: "efectivo", amount_bs: 208, received_bs: 250 }])).toEqual([
      { method: "efectivo", amount_bs: 208, received_bs: 250, change_bs: 42 },
    ]);
  });

  it("accepts a mixed payment that adds up exactly, without float drift", () => {
    const lines = settlePayments(0.3, [{ method: "tarjeta", amount_bs: 0.1 }, { method: "efectivo", amount_bs: 0.2 }]);
    expect(lines).toHaveLength(2);
  });

  it("rejects short, excess, unverified QR and insufficient cash", () => {
    expect(() => settlePayments(100, [{ method: "tarjeta", amount_bs: 90 }])).toThrow("Faltan 10.00");
    expect(() => settlePayments(100, [{ method: "tarjeta", amount_bs: 110 }])).toThrow("superan");
    expect(() => settlePayments(100, [{ method: "qr", amount_bs: 100 }])).toThrow("QR");
    expect(() => settlePayments(100, [{ method: "efectivo", amount_bs: 100, received_bs: 50 }])).toThrow("no alcanza");
    expect(() => settlePayments(100, [])).toThrow("forma de pago");
    expect(() => settlePayments(100, [{ method: "tarjeta", amount_bs: -100 }])).toThrow("Monto inválido");
  });
});

describe("table account", () => {
  it("charges all orders together and closes the visit", () => {
    const { state, bill } = payBill(servedTable(), table3, [{ method: "qr", amount_bs: 224, verified: true }], "carlos", NOW);
    expect(bill).toMatchObject({ id: "CTA-1", table: 3, total_bs: 224, waiter_id: "carlos", order_ids: ["PED-101", "PED-102"] });
    expect(bill.lines.map((l) => [l.product_id, l.qty, l.subtotal_bs])).toEqual([["PROD-01", 6, 168], ["PROD-04", 4, 40], ["PROD-05", 2, 16]]);
    expect(state.sessions[0]).toMatchObject({ status: "closed", bill_id: "CTA-1" });
    expect(state.orders.every((o) => o.bill_id === "CTA-1")).toBe(true);
    expect(() => payBill(state, table3, [{ method: "tarjeta", amount_bs: 224 }], "carlos", NOW)).toThrow("no está abierta");
  });

  it("ends pending calls when paid", () => {
    const s = callWaiter(servedTable(), "tok-3", "cuenta", NOW, "efectivo");
    const { state } = payBill(s, table3, [{ method: "tarjeta", amount_bs: 224 }], "carlos", NOW);
    expect(state.calls[0].status).toBe("done");
  });

  it("does not charge with orders unconfirmed or undelivered", () => {
    const pending = submitClientOrder(servedTable(), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
    expect(() => payBill(pending, table3, [{ method: "tarjeta", amount_bs: 224 }], "carlos", NOW)).toThrow("sin confirmar");
    const cooking = waiterOrder(openAt(3), [{ product_id: "PROD-05", qty: 1 }], "Mesa 3").state;
    expect(() => payBill(cooking, table3, [{ method: "tarjeta", amount_bs: 8 }], "carlos", NOW)).toThrow("Falta entregar");
  });

  it("cannot be closed without paying", () => {
    expect(() => closeTable(servedTable(), "SES-1", NOW)).toThrow("Cobra la cuenta");
    expect(() => payBill(openAt(3), table3, [{ method: "tarjeta", amount_bs: 1 }], "carlos", NOW)).toThrow("No hay nada que cobrar");
  });
});

describe("takeaway account", () => {
  it("adds one container per dish and is charged once, even before delivery", () => {
    const { state, order } = waiterOrder(createInitialState(), [{ product_id: "PROD-03", qty: 2 }], "Para llevar", "lucia");
    expect(state.stock["INS-13"]).toBe(98);
    const target = { kind: "llevar" as const, order_id: order.id };
    const paid = payBill(state, target, [{ method: "efectivo", amount_bs: 44, received_bs: 50 }], "lucia", NOW);
    expect(paid.bill).toMatchObject({ kind: "llevar", table: null, waiter_id: "lucia", total_bs: 44 });
    expect(paid.bill.payments[0].change_bs).toBe(6);
    expect(() => payBill(paid.state, target, [{ method: "tarjeta", amount_bs: 44 }], "lucia", NOW)).toThrow("ya fue cobrado");
  });
});

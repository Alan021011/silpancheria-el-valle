import { describe, expect, it } from "vitest";
import { buildFacts } from "../ai/facts";
import { catalog, officialTestCase as tc } from "../domain/catalog";
import { maxUnits } from "../domain/engine";
import { createInitialState } from "./initial";
import {
  advanceTicket,
  cancelClientOrder,
  confirmOrder,
  deliverTicket,
  editPendingOrder,
  placeOrder,
  rejectOrder,
  submitClientOrder,
  verifyOrder,
} from "./orders";
import { NOW, openAt, waiterOrder } from "./test-helpers";
import { advanceCall, callWaiter, closeTable, joinTable, MAX_CODE_ATTEMPTS, renewCode, resetAccess } from "./tables";

const items = [
  { product_id: "PROD-01", qty: 2 },
  { product_id: "PROD-04", qty: 1 },
];

describe("table access", () => {
  it("gives the token only for the right code of an open table", () => {
    const s = openAt(3);
    expect(joinTable(s, 3, "1003").token).toBe("tok-3");
    expect(joinTable(s, 3, "0000").token).toBeNull();
    expect(joinTable(s, 5, "1003").token).toBeNull();
  });

  it("locks after too many wrong codes until the waiter renews the code", () => {
    let s = openAt(3);
    for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) s = joinTable(s, 3, "0000").state;
    expect(joinTable(s, 3, "1003").token).toBeNull();
    s = renewCode(s, "SES-1", "1111");
    expect(joinTable(s, 3, "1111").token).toBe("tok-3");
  });

  it("a new code keeps phones inside; disconnecting throws them out", () => {
    const renewed = renewCode(openAt(3), "SES-1", "1111");
    expect(() => submitClientOrder(renewed, "tok-3", items, NOW)).not.toThrow();
    const reset = resetAccess(renewed, "SES-1", { code: "2222", token: "tok-new" });
    expect(() => submitClientOrder(reset, "tok-3", items, NOW)).toThrow("ya no está abierta");
    expect(joinTable(reset, 3, "2222").token).toBe("tok-new");
  });

  it("stops working once the table is closed", () => {
    const s = closeTable(openAt(3), "SES-1", NOW);
    expect(() => submitClientOrder(s, "tok-3", items, NOW)).toThrow("ya no está abierta");
  });
});

describe("client order lifecycle", () => {
  it("does not touch stock or reach the kitchen until the waiter confirms", () => {
    const { state, order } = submitClientOrder(openAt(3), "tok-3", items, NOW, "  Sin locoto  ");
    expect(order).toMatchObject({ status: "pending", tickets: [], notes: "Sin locoto", waiter_id: "carlos" });
    expect(state.stock["INS-01"]).toBe(2500);
    expect(buildFacts(state, NOW).sales_today_bs).toBe(0);

    const confirmed = confirmOrder(state, order.id, NOW);
    expect(confirmed.stock["INS-01"]).toBe(2500 - 280);
    expect(confirmed.orders[0].tickets.map((t) => t.area)).toEqual(["Cocina", "Barra"]);
    expect(buildFacts(confirmed, NOW).sales_today_bs).toBe(66);
  });

  it("lets the waiter check at the table and correct before approving", () => {
    const sent = submitClientOrder(openAt(3), "tok-3", items, NOW);
    let s = verifyOrder(sent.state, sent.order.id);
    expect(s.orders[0].verifying).toBe(true);
    s = editPendingOrder(s, sent.order.id, [{ product_id: "PROD-01", qty: 1 }], "Huevo bien cocido");
    expect(s.orders[0]).toMatchObject({ total_bs: 28, edited_by_waiter: true, status: "pending", notes: "Huevo bien cocido" });
    expect(s.stock).toEqual(sent.state.stock);
    s = confirmOrder(s, sent.order.id, NOW);
    expect(s.stock["INS-01"]).toBe(2500 - 140);
    expect(() => editPendingOrder(s, sent.order.id, items, "")).toThrow("ya no está pendiente");
  });

  it("keeps the price the client saw even if the menu changes before approval", () => {
    const sent = submitClientOrder(openAt(3), "tok-3", items, NOW);
    const raised = { ...sent.state, menuPrices: { ...sent.state.menuPrices, "PROD-01": 40 } };
    const edited = editPendingOrder(raised, sent.order.id, [{ product_id: "PROD-01", qty: 3 }], "");
    expect(edited.orders[0].total_bs).toBe(84);
  });

  it("keeps stock when rejected and stores the reason", () => {
    const { state, order } = submitClientOrder(openAt(3), "tok-3", items, NOW);
    const s = rejectOrder(state, order.id, "mesa_vacia");
    expect(s.orders[0]).toMatchObject({ status: "rejected", reject_reason: "mesa_vacia" });
    expect(s.stock).toEqual(state.stock);
    expect(() => confirmOrder(s, order.id, NOW)).toThrow();
  });

  it("lets the client cancel only before confirmation", () => {
    const { state, order } = submitClientOrder(openAt(3), "tok-3", items, NOW);
    expect(cancelClientOrder(state, "tok-3", order.id).orders[0].status).toBe("cancelled");
    expect(() => cancelClientOrder(confirmOrder(state, order.id, NOW), "tok-3", order.id)).toThrow("ya fue confirmado");
  });

  it("re-checks stock at confirmation time", () => {
    // The client asks for 7 juices (all there is); the waiter sells one first.
    const sent = submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-04", qty: 7 }], NOW);
    const sold = waiterOrder(sent.state, [{ product_id: "PROD-04", qty: 1 }], "Mesa 1").state;
    expect(() => confirmOrder(sold, sent.order.id, NOW)).toThrow("Stock insuficiente");
  });

  it("goes ready -> on the way -> delivered", () => {
    const sent = submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW);
    const id = sent.order.id;
    let s = confirmOrder(sent.state, id, NOW);
    expect(() => deliverTicket(s, id, "Barra", NOW)).toThrow("todavía no está lista");
    s = advanceTicket(advanceTicket(s, id, "Barra", NOW), id, "Barra", NOW);
    s = deliverTicket(s, id, "Barra", NOW);
    expect(s.orders[0].tickets[0].delivery).toBe("en_camino");
    expect(deliverTicket(s, id, "Barra", NOW).orders[0].tickets[0].delivery).toBe("entregado");
  });
});

describe("waiter-taken orders are always billable", () => {
  it("links to the open visit so the client can follow it", () => {
    expect(waiterOrder(openAt(3), items, "Mesa 3").order).toMatchObject({ source: "waiter", status: "confirmed", session_id: "SES-1" });
  });

  it("opens the table when it had no visit", () => {
    const { state, order } = waiterOrder(createInitialState(), items, "Mesa 5");
    expect(state.sessions).toHaveLength(1);
    expect(order.session_id).toBe(state.sessions[0].id);
  });

  it("refuses tables that do not exist", () => {
    for (const mode of ["Mesa 99", "Mesa", "Barra", ""]) {
      expect(() => waiterOrder(createInitialState(), items, mode), mode).toThrow("Mesa inválida");
    }
  });

  it("refuses to open a table without the secrets", () => {
    expect(() => placeOrder(createInitialState(), items, "Mesa 3", NOW)).toThrow("La mesa no está abierta");
  });
});

describe("waiter calls", () => {
  it("allows one active call per table and keeps the payment preference", () => {
    let s = callWaiter(openAt(3), "tok-3", "cuenta", NOW, "qr");
    expect(s.calls[0].pay_with).toBe("qr");
    expect(() => callWaiter(s, "tok-3", "ayuda", NOW)).toThrow("Ya llamaste");
    s = advanceCall(advanceCall(s, "LL-1", NOW), "LL-1", NOW);
    expect(callWaiter(s, "tok-3", "ayuda", NOW, "qr").calls[1].pay_with).toBeNull();
  });
});

describe("live availability after the official case", () => {
  it("leaves 1 juice, and beef for 3 classic, 2 special or 4 trancapechos", () => {
    let s = createInitialState();
    for (const o of tc.orders) s = waiterOrder(s, o.items, o.mode).state;
    expect(["PROD-01", "PROD-02", "PROD-03", "PROD-04"].map((p) => maxUnits(catalog, s.stock, p))).toEqual([3, 2, 4, 1]);
  });
});

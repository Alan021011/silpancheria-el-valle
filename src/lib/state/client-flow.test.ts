import { describe, expect, it } from "vitest";
import { buildFacts } from "../ai/facts";
import { catalog, officialTestCase as tc } from "../domain/catalog";
import { maxUnits } from "../domain/engine";
import {
  advanceCall,
  advanceTicket,
  callWaiter,
  cancelClientOrder,
  closeTable,
  confirmOrder,
  createInitialState,
  deliverTicket,
  joinTable,
  MAX_CODE_ATTEMPTS,
  openTable,
  placeOrder,
  rejectOrder,
  renewCode,
  submitClientOrder,
  type AppState,
} from "./state";

const NOW = "2026-11-28T12:00:00.000Z";
const open = (s: AppState = createInitialState()) =>
  openTable(s, { table: 3, waiter: "Carlos (demo)", code: "4821", token: "tok-3" }, NOW);
const items = [
  { product_id: "PROD-01", qty: 2 },
  { product_id: "PROD-04", qty: 1 },
];

describe("table access", () => {
  it("gives the token only for the right code of an open table", () => {
    const s = open();
    expect(joinTable(s, 3, "4821").token).toBe("tok-3");
    expect(joinTable(s, 3, "0000").token).toBeNull();
    expect(joinTable(s, 5, "4821").token).toBeNull();
  });

  it("locks after too many wrong codes until the waiter renews the code", () => {
    let s = open();
    for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) s = joinTable(s, 3, "0000").state;
    expect(joinTable(s, 3, "4821").token).toBeNull();
    s = renewCode(s, "SES-1", "1111");
    expect(joinTable(s, 3, "1111").token).toBe("tok-3");
  });

  it("stops working once the table is closed", () => {
    const s = closeTable(open(), "SES-1", NOW);
    expect(() => submitClientOrder(s, "tok-3", items, NOW)).toThrow("ya no está abierta");
  });
});

describe("client order lifecycle", () => {
  it("does not touch stock or reach the kitchen until the waiter confirms", () => {
    const { state, order } = submitClientOrder(open(), "tok-3", items, NOW);
    expect(order.status).toBe("pending");
    expect(order.tickets).toEqual([]);
    expect(state.stock["INS-01"]).toBe(2500);
    expect(buildFacts(state, NOW).sales_today_bs).toBe(0);

    const confirmed = confirmOrder(state, order.id, NOW);
    expect(confirmed.stock["INS-01"]).toBe(2500 - 280);
    expect(confirmed.orders[0].tickets.map((t) => t.area)).toEqual(["Cocina", "Barra"]);
    expect(buildFacts(confirmed, NOW).sales_today_bs).toBe(66);
  });

  it("keeps stock when rejected and stores the reason", () => {
    const { state, order } = submitClientOrder(open(), "tok-3", items, NOW);
    const s = rejectOrder(state, order.id, "Sin stock");
    expect(s.orders[0]).toMatchObject({ status: "rejected", reject_reason: "Sin stock" });
    expect(s.stock).toEqual(state.stock);
    expect(() => confirmOrder(s, order.id, NOW)).toThrow();
  });

  it("lets the client cancel only before confirmation", () => {
    const { state, order } = submitClientOrder(open(), "tok-3", items, NOW);
    expect(cancelClientOrder(state, "tok-3", order.id).orders[0].status).toBe("cancelled");
    expect(() => cancelClientOrder(confirmOrder(state, order.id, NOW), "tok-3", order.id)).toThrow("ya fue confirmado");
  });

  it("re-checks stock at confirmation time", () => {
    // The client asks for 7 juices (all there is); the waiter sells one first.
    const sent = submitClientOrder(open(), "tok-3", [{ product_id: "PROD-04", qty: 7 }], NOW);
    const sold = placeOrder(sent.state, [{ product_id: "PROD-04", qty: 1 }], "Mesa 1", NOW).state;
    expect(() => confirmOrder(sold, sent.order.id, NOW)).toThrow("Stock insuficiente");
  });

  it("goes ready -> on the way -> delivered, and only then the table can close", () => {
    const sent = submitClientOrder(open(), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW);
    const id = sent.order.id;
    let s = confirmOrder(sent.state, id, NOW);
    expect(() => deliverTicket(s, id, "Barra", NOW)).toThrow("todavía no está lista");
    s = advanceTicket(advanceTicket(s, id, "Barra", NOW), id, "Barra", NOW);
    expect(() => closeTable(s, "SES-1", NOW)).toThrow();
    s = deliverTicket(s, id, "Barra", NOW);
    expect(s.orders[0].tickets[0].delivery).toBe("en_camino");
    s = deliverTicket(s, id, "Barra", NOW);
    expect(closeTable(s, "SES-1", NOW).sessions[0].status).toBe("closed");
  });

  it("links waiter-taken orders to the open table so the client can follow them", () => {
    expect(placeOrder(open(), items, "Mesa 3", NOW).order).toMatchObject({
      source: "waiter",
      status: "confirmed",
      session_id: "SES-1",
    });
  });
});

describe("waiter calls", () => {
  it("allows one active call per table", () => {
    let s = callWaiter(open(), "tok-3", "cuenta", NOW);
    expect(() => callWaiter(s, "tok-3", "ayuda", NOW)).toThrow("Ya llamaste");
    s = advanceCall(advanceCall(s, "LL-1"), "LL-1");
    expect(callWaiter(s, "tok-3", "ayuda", NOW).calls).toHaveLength(2);
  });
});

describe("live availability after the official case", () => {
  it("leaves 1 juice, and beef for 3 classic, 2 special or 4 trancapechos", () => {
    let s = createInitialState();
    for (const o of tc.orders) s = placeOrder(s, o.items, o.mode, NOW).state;
    expect(["PROD-01", "PROD-02", "PROD-03", "PROD-04"].map((p) => maxUnits(catalog, s.stock, p))).toEqual([3, 2, 4, 1]);
  });
});

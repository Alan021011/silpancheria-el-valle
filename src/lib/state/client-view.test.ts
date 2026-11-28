import { describe, expect, it } from "vitest";
import { clientView, ticketStep } from "./client-view";
import { createInitialState, openTable, placeOrder, submitClientOrder } from "./state";

const NOW = "2026-11-28T12:00:00.000Z";

function twoTables() {
  let s = openTable(createInitialState(), { table: 3, waiter: "Carlos (demo)", code: "4821", token: "tok-3" }, NOW);
  s = openTable(s, { table: 5, waiter: "Lucía (demo)", code: "9999", token: "tok-5" }, NOW);
  s = submitClientOrder(s, "tok-5", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
  return placeOrder(s, [{ product_id: "PROD-01", qty: 1 }], "Mesa 3", NOW).state;
}

describe("client view privacy", () => {
  it("shows only the visit's own orders and total", () => {
    const v = clientView(twoTables(), "tok-3");
    expect(v.orders.map((o) => o.id)).toEqual(["PED-102"]);
    expect(v.total_bs).toBe(28);
  });

  it("never exposes costs, stock, codes, tokens or recommendations", () => {
    const json = JSON.stringify(clientView(twoTables(), "tok-3"));
    for (const secret of ["tok-3", "tok-5", "4821", "9999", "unit_cost", "stock", "consumed", "recommendation", "Lucía"])
      expect(json).not.toContain(secret);
  });

  it("rejects an unknown token", () => {
    expect(() => clientView(twoTables(), "nope")).toThrow();
  });
});

describe("timeline step per ticket", () => {
  it("maps kitchen status and delivery to one step", () => {
    expect(ticketStep({ status: "Pendiente", delivery: null })).toBe("confirmed");
    expect(ticketStep({ status: "En preparación", delivery: null })).toBe("preparing");
    expect(ticketStep({ status: "Listo", delivery: null })).toBe("ready");
    expect(ticketStep({ status: "Listo", delivery: "en_camino" })).toBe("on_the_way");
    expect(ticketStep({ status: "Listo", delivery: "entregado" })).toBe("delivered");
  });
});

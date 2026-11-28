import { describe, expect, it } from "vitest";
import { payBill } from "./billing";
import { clientView, ticketStep } from "./client-view";
import { submitClientOrder } from "./orders";
import { NOW, openAt, serve, waiterOrder } from "./test-helpers";

function twoTables() {
  let s = openAt(2, openAt(3));
  s = submitClientOrder(s, "tok-2", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
  return waiterOrder(s, [{ product_id: "PROD-01", qty: 1 }], "Mesa 3").state;
}

describe("client view privacy", () => {
  it("shows only the visit's own orders and account", () => {
    const v = clientView(twoTables(), "tok-3");
    expect(v.orders.map((o) => o.id)).toEqual(["PED-102"]);
    expect(v.account.total_bs).toBe(28);
  });

  it("never exposes costs, stock, codes, tokens or recommendations", () => {
    const json = JSON.stringify(clientView(twoTables(), "tok-3"));
    for (const secret of ["tok-3", "tok-2", "1003", "1002", "unit_cost", "stock", "consumed", "recommendation", "Lucía"])
      expect(json).not.toContain(secret);
  });

  it("rejects an unknown or empty token", () => {
    expect(() => clientView(twoTables(), "nope")).toThrow();
    expect(() => clientView(twoTables(), "")).toThrow();
  });
});

describe("after paying", () => {
  it("keeps read-only access to the receipt, without internal data or ordering", () => {
    const s = serve(twoTables(), "PED-102");
    const sessionId = s.sessions.find((x) => x.table === 3)!.id;
    const { state } = payBill(s, { kind: "mesa", session_id: sessionId }, [{ method: "efectivo", amount_bs: 28, received_bs: 50 }], "carlos", NOW);
    const v = clientView(state, "tok-3");
    expect(v.receipt).toMatchObject({ total_bs: 28, payments: [{ method: "efectivo", amount_bs: 28 }] });
    expect(v.menu).toEqual([]);
    expect(JSON.stringify(v)).not.toContain("received_bs");
    expect(() => submitClientOrder(state, "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW)).toThrow("ya no está abierta");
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

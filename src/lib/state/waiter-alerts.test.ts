import { describe, expect, it } from "vitest";
import { staffView, waiterActor } from "../auth/actor";
import { acknowledgeCancelByWaiter, advanceTicket, submitClientOrder } from "./orders";
import { cancelConfirmedOrder } from "./stock";
import { NOW, openAt, waiterOrder } from "./test-helpers";
import { alertKeys, readyTickets, voidedOrders } from "./waiter-alerts";

const carlos = waiterActor("carlos")!;
/** Table 3 belongs to Carlos; PED-101 is a plate already ready. */
function ready() {
  const s = waiterOrder(openAt(3), [{ product_id: "PROD-01", qty: 1 }], "Mesa 3").state;
  return advanceTicket(advanceTicket(s, "PED-101", "Cocina", NOW), "PED-101", "Cocina", NOW);
}
const keys = (s: ReturnType<typeof ready>) => alertKeys(staffView(s, carlos));

describe("what rings on the waiter's phone", () => {
  it("rings for an order to approve and for a plate ready", () => {
    const sent = submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
    expect(keys(sent)).toEqual(["pedido:PED-101"]);
    expect(keys(ready())).toEqual(["listo:PED-101:Cocina"]);
  });

  it("replaces a ready plate with the voided notice until the waiter sees it", () => {
    const voided = cancelConfirmedOrder(ready(), "PED-101", { reason: "x", return_stock: false }, NOW);
    expect(readyTickets(voided.orders)).toEqual([]);
    expect(keys(voided)).toEqual(["anulado:PED-101"]);
    const seen = acknowledgeCancelByWaiter(voided, "PED-101");
    expect(voidedOrders(seen.orders)).toEqual([]);
    expect(keys(seen)).toEqual([]);
  });

  it("only acknowledges voided orders", () => {
    expect(() => acknowledgeCancelByWaiter(ready(), "PED-101")).toThrow("no está anulado");
  });
});

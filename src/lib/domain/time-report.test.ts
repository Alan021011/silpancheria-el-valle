import { describe, expect, it } from "vitest";
import { advanceTicket, confirmOrder, deliverTicket, submitClientOrder } from "../state/orders";
import { advanceCall, callWaiter } from "../state/tables";
import { openAt } from "../state/test-helpers";
import { ticketWait } from "../state/times";
import { timeReport } from "./time-report";

const at = (minute: number, second = 0) => new Date(2026, 11, 13, 12, minute, second).toISOString();

describe("kitchen and waiter times", () => {
  /** Table 3 orders a dish and a drink, and calls its waiter. */
  function served() {
    let s = openAt(3);
    const token = s.sessions[0].token;
    s = submitClientOrder(s, token, [{ product_id: "PROD-01", qty: 1 }, { product_id: "PROD-05", qty: 1 }], at(0)).state;
    s = callWaiter(s, token, "ayuda", at(0));
    s = advanceCall(s, "LL-1", at(1, 30));
    s = confirmOrder(s, "PED-101", at(2));
    for (const [area, ready, picked, delivered] of [["Barra", 4, 5, 6], ["Cocina", 22, 27, 28]] as const) {
      s = advanceTicket(s, "PED-101", area, at(3));
      s = advanceTicket(s, "PED-101", area, at(ready));
      s = deliverTicket(s, "PED-101", area, at(picked));
      s = deliverTicket(s, "PED-101", area, at(delivered));
    }
    return s;
  }

  it("measures each step and counts the late ones", () => {
    const r = timeReport(served(), "2026-12-13");
    expect(r.totals.aprobar).toMatchObject({ avg: 120, late: 0 });
    expect(r.totals.llamada).toMatchObject({ count: 1, avg: 90 });
    expect(r.totals.barra).toMatchObject({ avg: 120, late: 0 });
    expect(r.totals.cocina).toMatchObject({ avg: 20 * 60, late: 1 });
    expect(r.totals.recoger).toMatchObject({ count: 2, avg: 180, max: 300, late: 1 });
    expect(r.totals.llevar).toMatchObject({ avg: 60 });
    expect(r.totals.mesa).toMatchObject({ avg: 28 * 60, late: 0 });
    expect(r.waiters).toMatchObject([{ id: "carlos", recoger: { avg: 180 } }]);
    expect(r.dishes.find((d) => d.id === "PROD-01")!.stat.avg).toBe(20 * 60);
  });

  it("leaves other days and unfinished steps out", () => {
    expect(timeReport(served(), "2026-12-12").totals.cocina).toBeNull();
    const s = confirmOrder(submitClientOrder(openAt(3), "tok-3", [{ product_id: "PROD-01", qty: 1 }], at(0)).state, "PED-101", at(1));
    expect(timeReport(s, "2026-12-13").totals.cocina).toBeNull();
    expect(ticketWait(s.orders[0], s.orders[0].tickets[0])).toEqual({ since: at(1), on: "cocina" });
  });
});

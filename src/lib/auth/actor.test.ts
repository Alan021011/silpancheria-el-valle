import { describe, expect, it } from "vitest";
import { submitClientOrder } from "../state/orders";
import { NOW, openAt, waiterOrder } from "../state/test-helpers";
import { assignTable } from "../state/tables";
import { ADMIN, KITCHEN, requireOrderAccess, requireTable, staffView, waiterActor } from "./actor";

const carlos = waiterActor("carlos")!;
const lucia = waiterActor("lucia")!;

/** Table 3 belongs to Carlos, table 2 to Lucía. */
function busyFloor() {
  const s = submitClientOrder(openAt(2, openAt(3)), "tok-2", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
  return waiterOrder(s, [{ product_id: "PROD-01", qty: 1 }], "Mesa 3").state;
}

describe("waiter permissions", () => {
  it("serves only the assigned tables and their orders", () => {
    const s = busyFloor();
    expect(() => requireTable(s, carlos, 3)).not.toThrow();
    expect(() => requireTable(s, carlos, 2)).toThrow("permiso");
    expect(() => requireOrderAccess(s, carlos, "PED-101")).toThrow("permiso");
    expect(() => requireOrderAccess(s, lucia, "PED-101")).not.toThrow();
    expect(() => requireOrderAccess(s, KITCHEN, "PED-101")).toThrow("permiso");
    expect(() => requireOrderAccess(s, ADMIN, "PED-101")).not.toThrow();
  });

  it("moves an open visit, with its orders, when the admin reassigns the table", () => {
    const s = assignTable(busyFloor(), 2, "carlos");
    expect(s.sessions.find((x) => x.table === 2)).toMatchObject({ waiter_id: "carlos", waiter: "Carlos (demo)" });
    expect(() => requireOrderAccess(s, carlos, "PED-101")).not.toThrow();
    expect(() => requireOrderAccess(s, lucia, "PED-101")).toThrow("permiso");
    expect(() => assignTable(s, 2, null)).toThrow("sin mesero");
  });
});

describe("what each role receives", () => {
  it("gives a waiter only their tables, without costs, codes of others or tokens", () => {
    const v = staffView(busyFloor(), carlos);
    expect(v.sessions.map((x) => x.table)).toEqual([3]);
    expect(v.orders.map((o) => o.id)).toEqual(["PED-102"]);
    expect(v.prices).toEqual({});
    expect(v.recommendations).toEqual([]);
    expect(JSON.stringify(v)).not.toContain("tok-");
    expect(JSON.stringify(v)).not.toContain("1002");
  });

  it("gives the kitchen only approved orders, without table codes or money records", () => {
    const v = staffView(busyFloor(), KITCHEN);
    expect(v.orders.map((o) => o.id)).toEqual(["PED-102"]);
    expect([v.sessions, v.bills, v.calls]).toEqual([[], [], []]);
  });

  it("never sends visit tokens, not even to the admin", () => {
    expect(JSON.stringify(staffView(busyFloor(), ADMIN))).not.toContain("tok-");
  });
});

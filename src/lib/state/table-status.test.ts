import { describe, expect, it } from "vitest";
import { createInitialState } from "./initial";
import { advanceTicket, confirmOrder, submitClientOrder } from "./orders";
import { tableStatus } from "./table-status";
import { NOW, openAt, serve } from "./test-helpers";
import { callWaiter } from "./tables";

describe("table status shown to the waiter", () => {
  it("follows the visit from free to served, with calls on top", () => {
    expect(tableStatus(createInitialState(), 3)).toBe("free");
    let s = openAt(3);
    expect(tableStatus(s, 3)).toBe("open");
    s = submitClientOrder(s, "tok-3", [{ product_id: "PROD-05", qty: 1 }], NOW).state;
    expect(tableStatus(s, 3)).toBe("to_confirm");
    s = confirmOrder(s, "PED-101", NOW);
    expect(tableStatus(s, 3)).toBe("cooking");
    const ready = advanceTicket(advanceTicket(s, "PED-101", "Barra", NOW), "PED-101", "Barra", NOW);
    expect(tableStatus(ready, 3)).toBe("ready");
    s = serve(s, "PED-101");
    expect(tableStatus(s, 3)).toBe("served");
    expect(tableStatus(callWaiter(s, "tok-3", "cuenta", NOW, "qr"), 3)).toBe("bill");
    expect(tableStatus(callWaiter(s, "tok-3", "ayuda", NOW), 3)).toBe("help");
  });
});

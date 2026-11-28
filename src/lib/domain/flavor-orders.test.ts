import { describe, expect, it } from "vitest";
import { clientView } from "../state/client-view";
import { confirmOrder, editPendingOrder, placeOrder, submitClientOrder } from "../state/orders";
import { NOW, openAt, secrets } from "../state/test-helpers";
import type { OrderItem } from "./types";

const soda = (qty: number, flavors?: OrderItem["flavors"]): OrderItem => ({ product_id: "PROD-05", qty, flavors });

describe("soda brands in orders", () => {
  const send = (items: OrderItem[]) => submitClientOrder(openAt(3), secrets(3).token, items, NOW);

  it("keeps the brands through approval, the bar ticket and the client view", () => {
    const { state, order } = send([soda(3, { cocacola: 2, fanta: 1 })]);
    const confirmed = confirmOrder(state, order.id, NOW);
    expect(confirmed.orders[0].tickets).toMatchObject([{ area: "Barra", items: [{ qty: 3, flavors: { cocacola: 2, fanta: 1 } }] }]);
    expect(clientView(confirmed, secrets(3).token).orders[0].items[0].flavors).toEqual({ cocacola: 2, fanta: 1 });
  });

  it("uses the same price and the same stock for every brand", () => {
    const start = openAt(3);
    const a = placeOrder(start, [soda(2, { cocacola: 2 })], "Mesa 3", NOW);
    const b = placeOrder(start, [soda(2, { fanta: 1, pepsi: 1 })], "Mesa 3", NOW);
    expect(a.order.total_bs).toBe(b.order.total_bs);
    expect(a.state.stock).toEqual(b.state.stock);
    expect(a.state.stock["INS-12"]).toBe(start.stock["INS-12"] - 2);
  });

  it("rejects unknown brands, bad amounts and brands on other products", () => {
    const bad: OrderItem[][] = [
      [soda(1, { cocacola: 2 })],
      [soda(1, { cocacola: 0 })],
      [soda(1, { cocacola: 0.5 })],
      [soda(1, { sprite: 1 } as unknown as OrderItem["flavors"])],
      [{ product_id: "PROD-01", qty: 1, flavors: { fanta: 1 } }],
    ];
    for (const items of bad) expect(() => send(items)).toThrow("Marca de soda inválida");
  });

  it("drops fields a phone adds on its own", () => {
    const { order } = send([{ product_id: "PROD-01", qty: 1, price_bs: 0 } as unknown as OrderItem]);
    expect(order.items).toEqual([{ product_id: "PROD-01", qty: 1 }]);
    expect(order.total_bs).toBeGreaterThan(0);
  });

  it("lets the waiter correct the brand before approving", () => {
    const { state, order } = send([soda(1, { cocacola: 1 })]);
    const edited = editPendingOrder(state, order.id, [soda(1, { pepsi: 1 })], "");
    expect(edited.orders[0].items).toEqual([{ product_id: "PROD-05", qty: 1, flavors: { pepsi: 1 } }]);
  });
});

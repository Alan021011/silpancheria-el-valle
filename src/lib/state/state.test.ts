import { describe, expect, it } from "vitest";
import type { Recommendation } from "../ai/types";
import { addRecommendation, reviewRecommendation, updateSupplyPrice } from "./admin";
import { createInitialState } from "./model";
import { advanceTicket } from "./orders";
import { NOW, waiterOrder } from "./test-helpers";

describe("orders and tickets", () => {
  it("numbers orders from 101 and splits tickets by area", () => {
    const { state, order } = waiterOrder(
      createInitialState(),
      [{ product_id: "PROD-01", qty: 6 }, { product_id: "PROD-04", qty: 4 }],
      "Mesa 3",
    );
    expect(order.id).toBe("PED-101");
    expect(order.tickets.map((t) => [t.area, t.status])).toEqual([["Cocina", "Pendiente"], ["Barra", "Pendiente"]]);
    expect(order.total_bs).toBe(208);
    expect(state.stock["INS-01"]).toBe(2500 - 840);
  });

  it("advances a ticket Pendiente -> En preparación -> Listo and then stops", () => {
    let s = waiterOrder(createInitialState(), [{ product_id: "PROD-05", qty: 2 }], "Mesa 1").state;
    s = advanceTicket(s, "PED-101", "Barra", NOW);
    expect(s.orders[0].tickets[0].status).toBe("En preparación");
    s = advanceTicket(s, "PED-101", "Barra", NOW);
    expect(s.orders[0].tickets[0].status).toBe("Listo");
    expect(() => advanceTicket(s, "PED-101", "Barra", NOW)).toThrow();
  });

  it("rejects an order without enough stock and keeps the state unchanged", () => {
    const s = createInitialState();
    expect(() => waiterOrder(s, [{ product_id: "PROD-04", qty: 8 }], "Mesa 2")).toThrow("Stock insuficiente");
    expect(s.stock["INS-11"]).toBe(3500);
    expect(s.sessions).toEqual([]);
  });
});

describe("prices and human review", () => {
  it("logs supplier price changes", () => {
    const s = updateSupplyPrice(createInitialState(), "INS-01", 0.056, NOW);
    expect(s.prices["INS-01"]).toBe(0.056);
    expect(s.priceLog).toEqual([{ supply_id: "INS-01", from_bs: 0.048, to_bs: 0.056, at: NOW }]);
  });

  const rec = {
    id: "REC-1",
    status: "pending",
    ai: { purchases: [], summary: "", price_actions: [{ product_id: "PROD-01", action: "raise", new_price_bs: 29, reason: "" }] },
  } as unknown as Recommendation;

  it("applies menu prices only when the admin approves", () => {
    const s = addRecommendation(createInitialState(), rec);
    expect(reviewRecommendation(s, "REC-1", "rejected", NOW).menuPrices["PROD-01"]).toBe(28);
    const approved = reviewRecommendation(s, "REC-1", "approved", NOW);
    expect(approved.menuPrices["PROD-01"]).toBe(29);
    expect(() => reviewRecommendation(approved, "REC-1", "approved", NOW)).toThrow();
  });

  it("keeps the admin note with the decision", () => {
    const s = reviewRecommendation(addRecommendation(createInitialState(), rec), "REC-1", "rejected", NOW, "  Compro mañana ");
    expect(s.recommendations[0]).toMatchObject({ status: "rejected", note: "Compro mañana" });
  });

  it("rejects a repeated supplier price, so the previous cost is not lost", () => {
    const s = updateSupplyPrice(createInitialState(), "INS-01", 0.056, NOW);
    expect(() => updateSupplyPrice(s, "INS-01", 0.056, NOW)).toThrow("igual al vigente");
  });
});

describe("kitchen safety and sale cost", () => {
  it("does not let a double click skip a step", () => {
    let s = waiterOrder(createInitialState(), [{ product_id: "PROD-05", qty: 1 }], "Mesa 1").state;
    s = advanceTicket(s, "PED-101", "Barra", NOW, "Pendiente");
    expect(() => advanceTicket(s, "PED-101", "Barra", NOW, "Pendiente")).toThrow("ya cambió");
  });

  it("stores the unit cost at confirmation, with the takeaway container", () => {
    const priced = updateSupplyPrice(createInitialState(), "INS-01", 0.056, NOW);
    const { order } = waiterOrder(priced, [{ product_id: "PROD-03", qty: 1 }, { product_id: "PROD-05", qty: 1 }], "Para llevar");
    expect(order.unit_costs["PROD-03"]).toBeCloseTo(10.425 + 0.8, 9);
    expect(order.unit_costs["PROD-05"]).toBeCloseTo(4.5, 9);
  });
});

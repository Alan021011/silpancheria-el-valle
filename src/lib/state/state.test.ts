import { describe, expect, it } from "vitest";
import type { Recommendation } from "../ai/types";
import { addRecommendation, advanceTicket, createInitialState, placeOrder, reviewRecommendation, updateSupplyPrice } from "./state";

const NOW = "2026-11-28T12:15:00.000Z";

describe("orders and tickets", () => {
  it("numbers orders from 101 and splits tickets by area", () => {
    const { state, order } = placeOrder(createInitialState(), [{ product_id: "PROD-01", qty: 6 }, { product_id: "PROD-04", qty: 4 }], "Mesa 3", NOW);
    expect(order.id).toBe("PED-101");
    expect(order.tickets.map((t) => [t.area, t.status])).toEqual([["Cocina", "Pendiente"], ["Barra", "Pendiente"]]);
    expect(order.total_bs).toBe(208);
    expect(state.stock["INS-01"]).toBe(2500 - 840);
  });

  it("advances a ticket Pendiente -> En preparación -> Listo and then stops", () => {
    let s = placeOrder(createInitialState(), [{ product_id: "PROD-05", qty: 2 }], "Mesa 1", NOW).state;
    s = advanceTicket(s, "PED-101", "Barra", NOW);
    expect(s.orders[0].tickets[0].status).toBe("En preparación");
    s = advanceTicket(s, "PED-101", "Barra", NOW);
    expect(s.orders[0].tickets[0].status).toBe("Listo");
    expect(() => advanceTicket(s, "PED-101", "Barra", NOW)).toThrow();
  });

  it("rejects an order without enough stock and keeps the state unchanged", () => {
    const s = createInitialState();
    expect(() => placeOrder(s, [{ product_id: "PROD-04", qty: 8 }], "Mesa 2", NOW)).toThrow("Stock insuficiente");
    expect(s.stock["INS-11"]).toBe(3500);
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

  it("records the admin decision and note without touching prices or stock", () => {
    const s = addRecommendation(createInitialState(), rec);
    const approved = reviewRecommendation(s, "REC-1", "approved", NOW, "  Compro mañana ");
    expect(approved.recommendations[0]).toMatchObject({ status: "approved", note: "Compro mañana" });
    expect(approved.menuPrices).toEqual(s.menuPrices);
    expect(approved.stock).toEqual(s.stock);
    expect(() => reviewRecommendation(approved, "REC-1", "rejected", NOW)).toThrow();
  });

  it("does not let a double click skip a step", () => {
    let s = placeOrder(createInitialState(), [{ product_id: "PROD-05", qty: 1 }], "Mesa 1", NOW).state;
    s = advanceTicket(s, "PED-101", "Barra", NOW, "Pendiente");
    expect(() => advanceTicket(s, "PED-101", "Barra", NOW, "Pendiente")).toThrow();
  });
});

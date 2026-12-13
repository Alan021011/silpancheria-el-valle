// Starting state, built from the official data. Server and tests only.
import { catalog, initialPrices, initialStock } from "../domain/catalog";
import { defaultAssignments, TABLE_NUMBERS } from "../domain/staff";
import { SCHEMA, type AppState } from "./model";

export function createInitialState(): AppState {
  return {
    schema: SCHEMA,
    version: 0,
    prices: initialPrices(),
    stock: initialStock(),
    menuPrices: Object.fromEntries(catalog.products.map((p) => [p.id, p.price_bs])),
    priceLog: [],
    stockLog: [],
    menuPriceLog: [],
    orders: [],
    nextOrderNumber: 101, // the brief's history ends at PED-100
    recommendations: [],
    assignments: Object.fromEntries(TABLE_NUMBERS.map((n) => [n, defaultAssignments[n] ?? null])),
    sessions: [],
    calls: [],
    nextCallNumber: 1,
    bills: [],
    audit: [],
  };
}

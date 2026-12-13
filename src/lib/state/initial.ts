// Starting state, built from the official data. Server and tests only.
import { catalog, initialPrices, initialStock } from "../domain/catalog";
import { defaultAssignments, demoWaiters, tableNumbers } from "../domain/staff";
import { SCHEMA, type AppState, type Settings } from "./model";
import { defaultSettings } from "./settings";

export function createInitialState(settings: Settings = defaultSettings()): AppState {
  return {
    schema: SCHEMA,
    version: 0,
    prices: initialPrices(),
    stock: initialStock(),
    menuPrices: { ...Object.fromEntries(catalog.products.map((p) => [p.id, p.price_bs])), ...settings.menu_prices },
    priceLog: [],
    stockLog: [],
    menuPriceLog: [],
    orders: [],
    nextOrderNumber: 101, // the brief's history ends at PED-100
    recommendations: [],
    assignments: Object.fromEntries(tableNumbers(settings.tables).map((n) => [n, defaultAssignments[n] ?? demoWaiters[(n - 1) % demoWaiters.length].id])),
    sessions: [],
    calls: [],
    nextCallNumber: 1,
    bills: [],
    audit: [],
    settings,
  };
}

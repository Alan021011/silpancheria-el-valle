// Loads the official challenge dataset from /data (see data/README.md).
import menu from "../../../data/01_menu.json";
import recipes from "../../../data/02_recetas.json";
import suppliers from "../../../data/03_proveedores.json";
import priceHistory from "../../../data/04_precios_historicos.json";
import inventory from "../../../data/05_inventario.json";
import sales from "../../../data/06_pedidos_ventas.json";
import waste from "../../../data/07_mermas.json";
import testCase from "../../../data/caso_practico.json";
import type {
  Catalog,
  PriceRecord,
  Product,
  Quantities,
  SaleRecord,
  Supplier,
  Supply,
  WasteRecord,
} from "./types";

export const catalog: Catalog = {
  products: menu as Product[],
  supplies: inventory as Supply[],
  suppliers: suppliers as Supplier[],
  recipes: recipes.recipes,
  takeaway: recipes.takeaway_rule,
};

export const priceHistoryData = priceHistory as PriceRecord[];
export const salesHistoryData = sales as SaleRecord[];
export const wasteData = waste as WasteRecord[];
export const officialTestCase = testCase;
export const supplyUnits = Object.fromEntries(catalog.supplies.map((s) => [s.id, s.unit]));

/** Orders from the brief that are part of the live test case, not history. */
export const TEST_CASE_ORDER_IDS = new Set(testCase.orders.map((o) => o.order_id));

export function initialStock(c: Catalog = catalog): Quantities {
  return Object.fromEntries(c.supplies.map((s) => [s.id, s.initial_stock]));
}

export function initialPrices(c: Catalog = catalog): Quantities {
  return Object.fromEntries(c.supplies.map((s) => [s.id, s.unit_cost_bs]));
}

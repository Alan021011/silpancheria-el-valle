// Domain types for Silpancheria El Valle. Units: g, ml or unid; money in Bs.

export type Area = "Cocina" | "Barra";
export type Category = "Platos" | "Bebidas";
export type Unit = "g" | "ml" | "unid";
export type TicketStatus = "Pendiente" | "En preparación" | "Listo";

export interface Product {
  id: string;
  name: string;
  category: Category;
  area: Area;
  price_bs: number;
  base_cost_bs: number;
}

export interface Supply {
  id: string;
  name: string;
  unit: Unit;
  supplier_id: string;
  unit_cost_bs: number;
  initial_stock: number;
  min_stock: number;
}

export interface Supplier {
  id: string;
  name: string;
}

export interface RecipeLine {
  supply_id: string;
  qty: number;
}

export type Recipes = Record<string, RecipeLine[]>;

export interface TakeawayRule {
  supply_id: string;
  qty_per_dish: number;
}

export interface PriceRecord {
  id: string;
  supply_id: string;
  supplier_id: string;
  date: string;
  unit_price_bs: number;
  unit: Unit;
  note: string;
}

export interface WasteRecord {
  id: string;
  date: string;
  supply_id: string;
  qty_lost: number;
  unit: Unit;
  reason: string;
}

export interface SaleRecord {
  order_id: string;
  datetime: string;
  mode: string;
  product_id: string;
  qty: number;
  unit_price_bs: number;
  subtotal_bs: number;
  status: string;
}

export const SODA_FLAVORS = ["cocacola", "fanta", "pepsi"] as const;
export type SodaFlavor = (typeof SODA_FLAVORS)[number];

export interface OrderItem {
  product_id: string;
  qty: number;
  /** Sodas only: units of each brand. Price and stock do not depend on it. */
  flavors?: Partial<Record<SodaFlavor, number>>;
}

/** "Mesa N" for dine-in or "Para llevar". */
export type OrderMode = string;

export const TAKEAWAY: OrderMode = "Para llevar";

export interface Catalog {
  products: Product[];
  supplies: Supply[];
  suppliers: Supplier[];
  recipes: Recipes;
  takeaway: TakeawayRule;
}

/** Stock and unit prices keyed by supply id. */
export type Quantities = Record<string, number>;

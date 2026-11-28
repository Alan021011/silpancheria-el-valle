// What any phone may know about the menu: names, areas, ingredient names and
// soda brands. No costs, quantities or stock. Screens import this file, never
// catalog.ts, so costs stay out of the JavaScript sent to diners and waiters.
// menu.test.ts keeps it in step with the official data.
import type { Lang } from "../i18n";
import { SODA_FLAVORS, type Area, type Category, type OrderItem, type Quantities, type SodaFlavor } from "./types";

export { SODA_FLAVORS, type SodaFlavor };

export interface MenuProduct {
  id: string;
  name: string;
  nameEn: string;
  category: Category;
  area: Area;
}

export const MENU: MenuProduct[] = [
  { id: "PROD-01", name: "Silpancho Clásico Cochabambino", nameEn: "Classic Cochabamba Silpancho", category: "Platos", area: "Cocina" },
  { id: "PROD-02", name: "Silpancho Especial (Doble Huevo y Extra Carne)", nameEn: "Special Silpancho (double egg, extra beef)", category: "Platos", area: "Cocina" },
  { id: "PROD-03", name: "Trancapecho (Silpancho en Pan)", nameEn: "Trancapecho (silpancho sandwich)", category: "Platos", area: "Cocina" },
  { id: "PROD-04", name: "Jugo de Naranja Natural (400 ml)", nameEn: "Fresh orange juice (400 ml)", category: "Bebidas", area: "Barra" },
  { id: "PROD-05", name: "Soda / Gaseosa Personal (500 ml)", nameEn: "Soda (500 ml)", category: "Bebidas", area: "Barra" },
];

/** The one soda product comes in several brands: same price and shared stock. */
export const SODA_ID = "PROD-05";

export const FLAVOR_NAMES: Record<SodaFlavor, string> = { cocacola: "Coca-Cola", fanta: "Fanta", pepsi: "Pepsi" };

export function productName(id: string, lang: Lang) {
  const p = MENU.find((x) => x.id === id);
  return p ? (lang === "en" ? p.nameEn : p.name) : id;
}

export const SUPPLY_NAMES: Record<string, string> = {
  "INS-01": "Carne de res (filete para apanar)",
  "INS-02": "Arroz blanco",
  "INS-03": "Papa blanca",
  "INS-04": "Huevo fresco de granja",
  "INS-05": "Pan molido (para apanar)",
  "INS-06": "Pan marraqueta / redondo grande",
  "INS-07": "Tomate fresco (para sarza)",
  "INS-08": "Cebolla roja (para sarza)",
  "INS-09": "Locoto fresco (para sarza)",
  "INS-10": "Aceite vegetal de fritura",
  "INS-11": "Naranja fresca para jugo",
  "INS-12": "Soda / Gaseosa botella 500 ml",
  "INS-13": "Envase desechable (solo para llevar)",
};

/** Short names a diner understands, for the supplies that appear in recipes. */
const INGREDIENT_NAMES: Record<string, Record<Lang, string>> = {
  "INS-01": { es: "Carne apanada", en: "Breaded beef" },
  "INS-02": { es: "Arroz", en: "Rice" },
  "INS-03": { es: "Papa", en: "Potato" },
  "INS-04": { es: "Huevo", en: "Egg" },
  "INS-05": { es: "Pan molido", en: "Breadcrumbs" },
  "INS-06": { es: "Pan marraqueta", en: "Marraqueta bread" },
  "INS-07": { es: "Tomate", en: "Tomato" },
  "INS-08": { es: "Cebolla roja", en: "Red onion" },
  "INS-09": { es: "Locoto", en: "Locoto chili" },
  "INS-10": { es: "Aceite vegetal", en: "Vegetable oil" },
  "INS-11": { es: "Naranja fresca", en: "Fresh orange" },
};

const DISH_SUPPLIES = ["INS-01", "INS-02", "INS-03", "INS-04", "INS-05", "INS-07", "INS-08", "INS-09", "INS-10"];

/** Supplies of each official recipe, without quantities. The soda is bottled. */
export const INGREDIENTS: Record<string, string[]> = {
  "PROD-01": DISH_SUPPLIES,
  "PROD-02": DISH_SUPPLIES,
  "PROD-03": ["INS-06", ...DISH_SUPPLIES],
  "PROD-04": ["INS-11"],
  "PROD-05": [],
};

export const ingredientNames = (productId: string, lang: Lang) => (INGREDIENTS[productId] ?? []).map((id) => INGREDIENT_NAMES[id]?.[lang] ?? id);

/** "1 Coca-Cola, 2 Fanta"; sodas ordered without a brand are called out for the bar. */
export function flavorSummary(item: OrderItem, lang: Lang): string {
  if (item.product_id !== SODA_ID) return "";
  const parts = SODA_FLAVORS.filter((f) => item.flavors?.[f]).map((f) => `${item.flavors![f]} ${FLAVOR_NAMES[f]}`);
  const unknown = item.qty - SODA_FLAVORS.reduce((s, f) => s + (item.flavors?.[f] ?? 0), 0);
  if (unknown > 0) parts.push(`${unknown} ${lang === "en" ? "brand not chosen" : "sin marca"}`);
  return parts.join(", ");
}

export function itemLabel(item: OrderItem, lang: Lang) {
  const flavors = flavorSummary(item, lang);
  return productName(item.product_id, lang) + (flavors ? ` · ${flavors}` : "");
}

// ---------- Carts ----------
// A cart maps a key to units. The key is the product id, or "id:brand" for sodas.

export const lineKey = (productId: string, flavor?: SodaFlavor) => (flavor ? `${productId}:${flavor}` : productId);

const keysOf = (productId: string) => [productId, ...(productId === SODA_ID ? SODA_FLAVORS.map((f) => lineKey(productId, f)) : [])];

export const qtyOf = (cart: Quantities, productId: string) => keysOf(productId).reduce((s, k) => s + (cart[k] ?? 0), 0);

/** Order items of a cart, never above what is available when that is given. */
export function cartToItems(cart: Quantities, available?: Quantities): OrderItem[] {
  return MENU.flatMap(({ id }) => {
    let room = available ? (available[id] ?? 0) : Infinity;
    let qty = 0;
    const flavors: Partial<Record<SodaFlavor, number>> = {};
    for (const key of keysOf(id)) {
      const n = Math.max(0, Math.min(cart[key] ?? 0, room));
      if (!n) continue;
      qty += n;
      room -= n;
      const flavor = SODA_FLAVORS.find((f) => key === lineKey(id, f));
      if (flavor) flavors[flavor] = n;
    }
    if (!qty) return [];
    return [Object.keys(flavors).length ? { product_id: id, qty, flavors } : { product_id: id, qty }];
  });
}

export function itemsToCart(items: OrderItem[]): Quantities {
  const cart: Quantities = {};
  for (const item of items) {
    let rest = item.qty;
    for (const f of SODA_FLAVORS) {
      const n = item.flavors?.[f] ?? 0;
      if (n) cart[lineKey(item.product_id, f)] = n;
      rest -= n;
    }
    if (rest > 0) cart[item.product_id] = rest;
  }
  return cart;
}

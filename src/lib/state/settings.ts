// The restaurant's own configuration: name, tables, waiters, prices and photos.
import { catalog } from "../domain/catalog";
import { PHOTO_KEYS } from "../domain/photos";
import { DEFAULT_TABLES, demoWaiters, MAX_TABLES, tableNumbers, waiterName } from "../domain/staff";
import { DomainError, type AppState, type Settings } from "./model";

export const defaultSettings = (): Settings => ({
  restaurant: "Silpanchería El Valle",
  tables: DEFAULT_TABLES,
  waiter_names: {},
  menu_prices: {},
  limits: { cocina: 15, barra: 5, mesero: 3 },
  photos: {},
});

export interface SettingsInput {
  restaurant?: string;
  tables?: number;
  waiter_names?: Record<string, string>;
  menu_prices?: Record<string, number>;
  limits?: Partial<Settings["limits"]>;
}

function text(value: unknown, max: number, what: string): string {
  const clean = typeof value === "string" ? value.trim() : "";
  if (!clean || clean.length > max) throw new DomainError(`${what}: escribe entre 1 y ${max} letras`);
  return clean;
}

/** Applies only the fields sent, so a form never overwrites what it did not change. */
export function updateSettings(s: AppState, input: SettingsInput, now: string): AppState {
  let next: AppState = { ...s, version: s.version + 1 };
  const settings: Settings = { ...s.settings };

  if (input.restaurant !== undefined) settings.restaurant = text(input.restaurant, 40, "Nombre del restaurante");

  if (input.tables !== undefined) {
    const n = input.tables;
    if (!Number.isInteger(n) || n < 1 || n > MAX_TABLES) throw new DomainError(`Las mesas van de 1 a ${MAX_TABLES}`);
    if (s.sessions.some((x) => x.status === "open" && x.table > n)) throw new DomainError("Cierra las mesas abiertas antes de quitarlas");
    settings.tables = n;
    // A new table gets a waiter right away, so it can be opened.
    next.assignments = Object.fromEntries(
      tableNumbers(n).map((t) => [t, t in s.assignments ? s.assignments[t] : demoWaiters[(t - 1) % demoWaiters.length].id]),
    );
  }

  if (input.waiter_names !== undefined) {
    settings.waiter_names = { ...settings.waiter_names };
    for (const [id, name] of Object.entries(input.waiter_names)) {
      if (!demoWaiters.some((w) => w.id === id)) throw new DomainError("Mesero desconocido");
      settings.waiter_names[id] = text(name, 30, "Nombre del mesero");
    }
    next.sessions = s.sessions.map((x) => (x.status === "open" ? { ...x, waiter: waiterName(x.waiter_id, settings.waiter_names) } : x));
  }

  if (input.menu_prices !== undefined) {
    settings.menu_prices = { ...settings.menu_prices };
    const menuPrices = { ...s.menuPrices };
    const log = [...s.menuPriceLog];
    for (const [id, value] of Object.entries(input.menu_prices)) {
      if (!catalog.products.some((p) => p.id === id)) throw new DomainError("Producto desconocido");
      if (!Number.isFinite(value) || value <= 0 || value > 1000) throw new DomainError("El precio de venta va de 0,01 a 1000 Bs");
      const price = Math.round(value * 100) / 100;
      if (price !== menuPrices[id]) log.push({ product_id: id, from_bs: menuPrices[id], to_bs: price, at: now, recommendation_id: "manual" });
      menuPrices[id] = price;
      settings.menu_prices[id] = price;
    }
    next = { ...next, menuPrices, menuPriceLog: log };
  }

  if (input.limits !== undefined) {
    settings.limits = { ...settings.limits };
    for (const [key, value] of Object.entries(input.limits)) {
      if (!Object.hasOwn(settings.limits, key)) throw new DomainError("Tiempo desconocido");
      if (!Number.isInteger(value) || value < 1 || value > 120) throw new DomainError("Los tiempos van de 1 a 120 minutos");
      settings.limits[key as keyof Settings["limits"]] = value;
    }
  }

  return { ...next, settings };
}

/** Records that a dish has its own photo, or removes it (at = null). */
export function setPhoto(s: AppState, key: string, at: number | null): AppState {
  if (!PHOTO_KEYS.includes(key)) throw new DomainError("Foto desconocida");
  const photos = { ...s.settings.photos };
  if (at === null) delete photos[key];
  else photos[key] = at;
  return { ...s, version: s.version + 1, settings: { ...s.settings, photos } };
}

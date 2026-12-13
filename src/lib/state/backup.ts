// A backup is the saved state as a file the owner can keep elsewhere. PINs are
// not part of it; the phones' visit tokens are left out.
import { createInitialState } from "./initial";
import { DomainError, SCHEMA, type AppState } from "./model";
import { defaultSettings } from "./settings";

export const exportBackup = (s: AppState): AppState => ({ ...s, sessions: s.sessions.map((x) => ({ ...x, token: "" })) });

const invalid = () => {
  throw new DomainError("El archivo no es un respaldo válido de este sistema");
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks an uploaded file before it replaces the saved data. */
export function parseBackup(input: unknown): AppState {
  if (!isObject(input) || input.schema !== SCHEMA) invalid();
  const data = { stockLog: [], settings: defaultSettings(), ...(input as Record<string, unknown>) } as Record<string, unknown>;
  const empty = createInitialState();

  for (const key of ["prices", "stock", "menuPrices"] as const) {
    const values = data[key];
    if (!isObject(values) || !Object.keys(empty[key]).every((id) => Number.isFinite(values[id]))) invalid();
  }
  for (const key of ["priceLog", "stockLog", "menuPriceLog", "orders", "recommendations", "sessions", "calls", "bills", "audit"] as const) {
    const list = data[key];
    if (!Array.isArray(list) || !list.every(isObject)) invalid();
  }
  for (const key of ["version", "nextOrderNumber", "nextCallNumber"] as const) if (!Number.isInteger(data[key])) invalid();
  if (!isObject(data.assignments)) invalid();
  if (!isObject(data.settings)) invalid();
  // Settings added later start with their defaults.
  const settings: Record<string, unknown> = { ...defaultSettings(), ...(data.settings as Record<string, unknown>) };
  data.settings = settings;
  if (typeof settings.restaurant !== "string" || !Number.isInteger(settings.tables)) invalid();
  if (!["waiter_names", "menu_prices", "limits", "photos"].every((key) => isObject(settings[key]))) invalid();
  const orders = data.orders as Record<string, unknown>[];
  if (!orders.every((o) => typeof o.id === "string" && Array.isArray(o.items) && Array.isArray(o.tickets) && isObject(o.consumed))) invalid();

  const state = data as unknown as AppState;
  // A new token each: an empty one must never match a phone without a token.
  return { ...state, sessions: state.sessions.map((x) => ({ ...x, token: crypto.randomUUID() })) };
}

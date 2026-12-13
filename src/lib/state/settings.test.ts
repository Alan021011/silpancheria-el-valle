import { describe, expect, it } from "vitest";
import { exportBackup, parseBackup } from "./backup";
import { clientView } from "./client-view";
import { createInitialState } from "./initial";
import { setPhoto, updateSettings, type SettingsInput } from "./settings";
import { assignTable } from "./tables";
import { NOW, openAt, waiterOrder } from "./test-helpers";

const item = [{ product_id: "PROD-01", qty: 1 }];

describe("restaurant settings", () => {
  it("adds tables with a waiter and lets them take orders", () => {
    const s = updateSettings(createInitialState(), { tables: 9 }, NOW);
    expect(Object.keys(s.assignments)).toHaveLength(9);
    expect(s.assignments[9]).toBeTruthy();
    const open = openAt(9, s);
    expect(waiterOrder(open, item, "Mesa 9", s.assignments[9]).state.orders).toHaveLength(1);
    expect(() => updateSettings(open, { tables: 4 }, NOW)).toThrow("Cierra las mesas");
  });

  it("removes tables, which then stop existing", () => {
    const s = updateSettings(createInitialState(), { tables: 4 }, NOW);
    expect(Object.keys(s.assignments)).toEqual(["1", "2", "3", "4"]);
    expect(() => assignTable(s, 5, "carlos")).toThrow("Mesa inválida");
    expect(() => waiterOrder(s, item, "Mesa 5")).toThrow("Mesa inválida");
  });

  it("renames the restaurant and the waiters, in open visits too", () => {
    const s = updateSettings(openAt(3), { restaurant: "  Doña Rosa ", waiter_names: { carlos: "Pedro" } }, NOW);
    const session = s.sessions[0];
    expect(session.waiter).toBe("Pedro");
    expect(clientView(s, session.token)).toMatchObject({ restaurant: "Doña Rosa", waiter: "Pedro" });
  });

  it("uses the new price in later orders and records the change", () => {
    const s = updateSettings(createInitialState(), { menu_prices: { "PROD-01": 30.456 } }, NOW);
    expect(s.menuPrices["PROD-01"]).toBe(30.46);
    expect(s.menuPriceLog).toMatchObject([{ product_id: "PROD-01", to_bs: 30.46, recommendation_id: "manual" }]);
    expect(createInitialState(s.settings).menuPrices["PROD-01"]).toBe(30.46);
    expect(waiterOrder(openAt(3, s), item, "Mesa 3").state.orders[0].total_bs).toBe(30.46);
  });

  it("refuses values that make no sense", () => {
    const s = createInitialState();
    const invalid: SettingsInput[] = [{ restaurant: " " }, { tables: 0 }, { tables: 31 }, { tables: 2.5 }, { waiter_names: { nobody: "x" } }, { menu_prices: { "PROD-01": 0 } }, { menu_prices: { x: 5 } }];
    for (const bad of invalid) expect(() => updateSettings(s, bad, NOW)).toThrow();
    expect(() => setPhoto(s, "../state", 1)).toThrow("desconocida");
  });

  it("travels in the backup, and older backups get the defaults", () => {
    const s = updateSettings(createInitialState(), { restaurant: "Doña Rosa", tables: 8 }, NOW);
    expect(parseBackup(JSON.parse(JSON.stringify(exportBackup(s)))).settings).toEqual(s.settings);
    const old: Record<string, unknown> = JSON.parse(JSON.stringify(exportBackup(createInitialState())));
    delete old.settings;
    expect(parseBackup(old).settings.tables).toBe(6);
  });
});

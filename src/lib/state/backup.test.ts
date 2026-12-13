import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exportBackup, parseBackup } from "./backup";
import { createInitialState } from "./initial";
import { FileStore } from "./store";
import { openAt, waiterOrder } from "./test-helpers";

const withOrder = () => waiterOrder(openAt(3), [{ product_id: "PROD-05", qty: 2 }], "Mesa 3").state;
const roundTrip = (s = withOrder()) => JSON.parse(JSON.stringify(exportBackup(s)));

describe("backup file", () => {
  it("keeps the data and leaves the visit tokens out", () => {
    const file = roundTrip();
    expect(JSON.stringify(file)).not.toContain("tok-3");
    const restored = parseBackup(file);
    expect(restored.orders).toEqual(withOrder().orders);
    expect(restored.stock).toEqual(withOrder().stock);
    expect(restored.sessions[0].token).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("refuses anything that is not a backup", () => {
    const good = roundTrip();
    for (const bad of [null, [], "x", {}, { ...good, schema: 1 }, { ...good, stock: {} }, { ...good, orders: [{}] }, { ...good, bills: null }])
      expect(() => parseBackup(bad)).toThrow("respaldo válido");
  });
});

describe("automatic copies", () => {
  let dir: string;
  let file: string;
  const copies = async () => (await readdir(path.join(dir, "backups"))).sort();
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "silpancheria-"));
    file = path.join(dir, "state.json");
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("keeps what the day started with, once", async () => {
    const store = new FileStore(file);
    await store.update(() => withOrder());
    await store.update((s) => ({ ...s, version: 50 }));
    await store.update((s) => ({ ...s, version: 60 }));
    const [copy, ...rest] = await copies();
    expect(rest).toEqual([]);
    expect(copy).toMatch(/^dia-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(await readFile(path.join(dir, "backups", copy), "utf8")).version).toBe(withOrder().version);
  });

  it("copies the data before a reset or a restore", async () => {
    const store = new FileStore(file);
    await store.update(() => withOrder());
    await store.reset();
    await store.restore(createInitialState());
    const names = await copies();
    expect(names.filter((n) => n.endsWith("-reiniciar.json"))).toHaveLength(1);
    expect(names.filter((n) => n.endsWith("-restaurar.json"))).toHaveLength(1);
    const before = names.find((n) => n.endsWith("-reiniciar.json"))!;
    expect(JSON.parse(await readFile(path.join(dir, "backups", before), "utf8")).orders).toHaveLength(1);
  });
});

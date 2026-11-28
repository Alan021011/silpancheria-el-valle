import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileStore } from "./store";
import { openAt, waiterOrder } from "./test-helpers";

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "silpancheria-"));
  file = path.join(dir, "data", "state.json");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("file store", () => {
  it("keeps orders and visits across a restart", async () => {
    await new FileStore(file).update((s) => waiterOrder(openAt(3, s), [{ product_id: "PROD-05", qty: 2 }], "Mesa 3").state);
    const reopened = await new FileStore(file).read();
    expect(reopened.orders.map((o) => o.id)).toEqual(["PED-101"]);
    expect(reopened.stock["INS-12"]).toBe(46);
  });

  it("serializes concurrent updates without losing any", async () => {
    const store = new FileStore(file);
    await Promise.all(Array.from({ length: 10 }, () => store.update((s) => ({ ...s, version: s.version + 1 }))));
    expect((await new FileStore(file).read()).version).toBe(10);
  });

  it("does not save anything when a change fails, and keeps working", async () => {
    const store = new FileStore(file);
    await expect(
      store.update(() => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    await store.update((s) => ({ ...s, version: 7 }));
    expect((await store.read()).version).toBe(7);
  });

  it("keeps a copy of an unreadable file and starts clean", async () => {
    await new FileStore(file).update((s) => s);
    await writeFile(file, "{ broken", "utf8");
    expect((await new FileStore(file).read()).orders).toEqual([]);
    expect((await readdir(path.dirname(file))).some((f) => f.endsWith(".bak"))).toBe(true);
  });
});

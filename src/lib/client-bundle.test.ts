// The diner's and the waiter's phones must never download costs. Any value
// import reaching the catalog or the data files would put them in the JavaScript.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });

/** Files imported at run time; `import type` is erased by the compiler. */
function valueImports(file: string): string[] {
  const code = readFileSync(file, "utf8");
  const found = [...code.matchAll(/^(?:import|export)\s+(?!type\s)(?:[^;'"]*?\sfrom\s+)?["']([^"']+)["']/gm)].map((m) => m[1]);
  return found.flatMap((spec) => {
    if (!spec.startsWith(".") && !spec.startsWith("@/")) return [];
    const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : path.resolve(path.dirname(file), spec);
    const hit = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((f) => existsSync(f) && statSync(f).isFile());
    return hit ? [hit] : [];
  });
}

/** Chain of imports from `entry` to cost data, or null if there is none. */
function pathToCosts(entry: string, seen = new Set<string>()): string[] | null {
  if (/[\\/]domain[\\/]catalog\.ts$|\.json$/.test(entry)) return [entry];
  if (seen.has(entry)) return null;
  seen.add(entry);
  for (const next of valueImports(entry)) {
    const rest = pathToCosts(next, seen);
    if (rest) return [entry, ...rest];
  }
  return null;
}

const name = (f: string) => path.relative(SRC, f).replaceAll("\\", "/");

describe("what reaches the phones", () => {
  // The admin screen is the one place allowed to work with costs in the browser.
  const entries = walk(SRC).filter(
    (f) => /\.tsx?$/.test(f) && /^["']use client["']/.test(readFileSync(f, "utf8")) && !name(f).includes("(staff)/admin/"),
  );

  it("checks the diner's and the waiter's screens", () => {
    expect(entries.map(name)).toEqual(expect.arrayContaining(["components/client/client-table.tsx", "components/waiter/waiter-app.tsx"]));
  });

  it("finds a chain to the catalog when there is one", () => {
    expect(pathToCosts(path.join(SRC, "lib/state/orders.ts"))).not.toBeNull();
  });

  it.each(entries.map((f) => [name(f), f]))("%s cannot reach cost data", (_, file) => {
    expect(pathToCosts(file)?.map(name) ?? null).toBeNull();
  });
});

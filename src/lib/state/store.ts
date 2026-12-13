// Persistence boundary. The file store keeps orders, accounts and history on the
// laptop across restarts, with no external accounts or internet. A database
// store can implement the same interface.
import { constants, copyFile, mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { localDay } from "../domain/insights";
import { createInitialState } from "./initial";
import { SCHEMA, type AppState } from "./model";
import { defaultSettings } from "./settings";

export interface Store {
  read(): Promise<AppState>;
  /** Applies a pure transition and persists the result. Calls are serialized. */
  update(fn: (s: AppState) => AppState): Promise<AppState>;
  reset(): Promise<AppState>;
  /** Replaces all the data with a backup. */
  restore(next: AppState): Promise<AppState>;
}

/** Automatic copies kept in the "backups" folder: one per day, and one before each replacement. */
const KEEP = { "dia-": 30, "antes-": 10 };

export class FileStore implements Store {
  private state: Promise<AppState> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private file: string) {}

  private async load(): Promise<AppState> {
    let text: string;
    try {
      text = await readFile(this.file, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return createInitialState();
      throw e;
    }
    try {
      const saved = JSON.parse(text) as AppState;
      // Lists added later start empty, so an older saved file is still loaded.
      if (saved.schema === SCHEMA) return { ...saved, stockLog: saved.stockLog ?? [], settings: { ...defaultSettings(), ...saved.settings } };
    } catch {
      // Unreadable file: handled below, keeping a copy.
    }
    await writeFile(`${this.file}.${Date.now()}.bak`, text, "utf8");
    return createInitialState();
  }

  /** Copies the saved file, if any, without replacing a copy already made. A failure never blocks saving. */
  private async keepCopy(prefix: keyof typeof KEEP, name: string) {
    const dir = path.join(path.dirname(this.file), "backups");
    try {
      await mkdir(dir, { recursive: true });
      await copyFile(this.file, path.join(dir, `${prefix}${name}.json`), constants.COPYFILE_EXCL);
      const old = (await readdir(dir)).filter((f) => f.startsWith(prefix)).sort().slice(0, -KEEP[prefix]);
      await Promise.all(old.map((f) => unlink(path.join(dir, f))));
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "EEXIST") console.warn("Could not keep a backup copy", e);
    }
  }

  private async save(s: AppState) {
    await mkdir(path.dirname(this.file), { recursive: true });
    // What the day started with: taken before its first change.
    await this.keepCopy("dia-", localDay(new Date().toISOString()));
    const data = JSON.stringify(s);
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, data, "utf8");
    try {
      await rename(tmp, this.file); // atomic replace
    } catch {
      // Sync tools such as OneDrive can briefly lock the target on Windows.
      await writeFile(this.file, data, "utf8");
    }
  }

  read() {
    return (this.state ??= this.load());
  }

  update(fn: (s: AppState) => AppState, replacing?: "reiniciar" | "restaurar"): Promise<AppState> {
    const run = this.queue.then(async () => {
      const next = fn(await this.read());
      if (replacing) await this.keepCopy("antes-", `${new Date().toISOString().replace(/[:.]/g, "-")}-${replacing}`);
      await this.save(next);
      this.state = Promise.resolve(next);
      return next;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  reset() {
    // The restaurant's configuration stays. Keep the version increasing so polling clients notice the reset.
    return this.update((s) => ({ ...createInitialState(s.settings), assignments: s.assignments, version: s.version + 1 }), "reiniciar");
  }

  restore(next: AppState) {
    return this.update((s) => ({ ...next, version: Math.max(s.version, next.version) + 1 }), "restaurar");
  }
}

// Survives Next.js hot reloads in development.
const g = globalThis as unknown as { __silpancheriaStore?: Store };

export const dataFile = () => process.env.DATA_FILE || path.join(process.cwd(), ".data", "state.json");

export function getStore(): Store {
  const file = dataFile();
  return (g.__silpancheriaStore ??= new FileStore(file));
}

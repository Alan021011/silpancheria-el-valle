// Persistence boundary. The file store keeps orders, accounts and history on the
// laptop across restarts, with no external accounts or internet. A database
// store can implement the same interface.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInitialState } from "./initial";
import { SCHEMA, type AppState } from "./model";

export interface Store {
  read(): Promise<AppState>;
  /** Applies a pure transition and persists the result. Calls are serialized. */
  update(fn: (s: AppState) => AppState): Promise<AppState>;
  reset(): Promise<AppState>;
}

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
      if (saved.schema === SCHEMA) return { ...saved, stockLog: saved.stockLog ?? [] };
    } catch {
      // Unreadable file: handled below, keeping a copy.
    }
    await writeFile(`${this.file}.${Date.now()}.bak`, text, "utf8");
    return createInitialState();
  }

  private async save(s: AppState) {
    await mkdir(path.dirname(this.file), { recursive: true });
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

  update(fn: (s: AppState) => AppState): Promise<AppState> {
    const run = this.queue.then(async () => {
      const next = fn(await this.read());
      await this.save(next);
      this.state = Promise.resolve(next);
      return next;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  reset() {
    // Keep the version increasing so polling clients notice the reset.
    return this.update((s) => ({ ...createInitialState(), version: s.version + 1 }));
  }
}

// Survives Next.js hot reloads in development.
const g = globalThis as unknown as { __silpancheriaStore?: Store };

export function getStore(): Store {
  const file = process.env.DATA_FILE || path.join(process.cwd(), ".data", "state.json");
  return (g.__silpancheriaStore ??= new FileStore(file));
}

// Persistence boundary. The in-memory store runs locally with no accounts;
// a Supabase store can implement the same interface for multi-device deploys.
import { createInitialState, type AppState } from "./state";

export interface Store {
  read(): Promise<AppState>;
  /** Applies a pure transition and persists the result. Calls are serialized. */
  update(fn: (s: AppState) => AppState): Promise<AppState>;
  reset(): Promise<AppState>;
}

class MemoryStore implements Store {
  private state = createInitialState();
  private queue: Promise<unknown> = Promise.resolve();

  async read() {
    return this.state;
  }

  update(fn: (s: AppState) => AppState): Promise<AppState> {
    const run = this.queue.then(() => {
      this.state = fn(this.state);
      return this.state;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  async reset() {
    // Keep the version increasing so polling clients notice the reset.
    return this.update((s) => ({ ...createInitialState(), version: s.version + 1 }));
  }
}

// Survives Next.js hot reloads in development.
const g = globalThis as unknown as { __silpancheriaStore?: Store };

export function getStore(): Store {
  return (g.__silpancheriaStore ??= new MemoryStore());
}

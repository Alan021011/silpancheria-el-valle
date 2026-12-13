// After several wrong PINs, that person's sign-in waits. Kept in memory: a
// restart clears it, which is enough to stop guessing over the local network.
export const MAX_PIN_FAILURES = 5;
export const PIN_LOCK_MS = 60_000;

const failures = new Map<string, { count: number; until: number }>();

/** Seconds left before this identity may try again; 0 when it may. */
export function lockedFor(identity: string, now = Date.now()): number {
  return Math.max(0, Math.ceil(((failures.get(identity)?.until ?? 0) - now) / 1000));
}

export function pinFailed(identity: string, now = Date.now()) {
  const count = (failures.get(identity)?.count ?? 0) + 1;
  // After the lock, each new mistake locks again until a right PIN clears it.
  failures.set(identity, { count, until: count >= MAX_PIN_FAILURES ? now + PIN_LOCK_MS : 0 });
}

export const pinSucceeded = (identity: string) => void failures.delete(identity);

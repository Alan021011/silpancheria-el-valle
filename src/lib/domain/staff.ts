// SYNTHETIC DEMO DATA. The official dataset has no waiters or tables; these are
// fictitious first names used only to show table assignment.
export interface Waiter {
  id: string;
  name: string;
}

export const demoWaiters: Waiter[] = [
  { id: "carlos", name: "Carlos (demo)" },
  { id: "lucia", name: "Lucía (demo)" },
  { id: "marco", name: "Marco (demo)" },
];

export const DEFAULT_TABLES = 6;
export const MAX_TABLES = 30;
export const tableNumbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** Starting assignment for the demo; the admin can change it. */
export const defaultAssignments: Record<number, string> = {
  1: "carlos",
  2: "lucia",
  3: "carlos",
  4: "lucia",
  5: "carlos",
  6: "marco",
};

/** Names typed by the owner replace the demo ones. */
export const waiterName = (id: string | null | undefined, names: Record<string, string> = {}) =>
  (id && names[id]) || (demoWaiters.find((w) => w.id === id)?.name ?? "—");

export const staffWaiters = (names: Record<string, string> = {}): Waiter[] => demoWaiters.map((w) => ({ id: w.id, name: waiterName(w.id, names) }));

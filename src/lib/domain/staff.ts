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

export const TABLE_NUMBERS = [1, 2, 3, 4, 5, 6];

/** Starting assignment for the demo; the admin can change it. */
export const defaultAssignments: Record<number, string> = {
  1: "carlos",
  2: "lucia",
  3: "carlos",
  4: "lucia",
  5: "carlos",
  6: "marco",
};

export const waiterName = (id: string | null | undefined) => demoWaiters.find((w) => w.id === id)?.name ?? "—";

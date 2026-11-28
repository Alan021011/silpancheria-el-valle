import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { assignTable } from "@/lib/state/tables";

/** Admin assigns a waiter to a table. */
export async function POST(req: Request) {
  try {
    const { table, waiter_id } = await body<{ table: number; waiter_id: string | null }>(req);
    await staffUpdate(req, (s, actor) => {
      requireRole(actor, "admin");
      return {
        state: assignTable(s, Number(table), waiter_id || null),
        action: "asignar_mesa",
        target: `Mesa ${table} -> ${waiter_id || "sin mesero"}`,
      };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

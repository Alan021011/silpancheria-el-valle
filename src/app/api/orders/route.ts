import { body, fail, ok } from "@/lib/api/respond";
import { newSecrets, staffUpdate } from "@/lib/api/staff";
import { requireRole, requireTable } from "@/lib/auth/actor";
import type { OrderItem } from "@/lib/domain/types";
import { placeOrder, tableOfMode } from "@/lib/state/orders";
import type { Order } from "@/lib/state/model";

/** Order taken by the waiter or cashier: confirmed immediately. */
export async function POST(req: Request) {
  try {
    const { items, mode, notes } = await body<{ items: OrderItem[]; mode: string; notes?: string }>(req);
    const secrets = newSecrets();
    let order: Order | undefined;
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin", "waiter");
      const table = tableOfMode(String(mode ?? ""));
      if (table !== null) requireTable(s, actor, table);
      const r = placeOrder(s, items ?? [], String(mode), now, {
        notes,
        visit: secrets,
        waiterId: actor.role === "waiter" ? actor.id : null,
      });
      order = r.order;
      return { state: r.state, action: "pedido_mesero", target: r.order.id };
    });
    return ok({ ...order!, unit_costs: {} }, 201);
  } catch (e) {
    return fail(e);
  }
}

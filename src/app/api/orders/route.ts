import { body, fail, ok } from "@/lib/api/respond";
import type { OrderItem } from "@/lib/domain/types";
import { DomainError } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Open on purpose: the waiter screen has no login in this version. */
export async function POST(req: Request) {
  try {
    const { items, mode } = await body<{ items: OrderItem[]; mode: string }>(req);
    if (!Array.isArray(items)) throw new DomainError("El pedido está vacío");
    const order = await getStore().placeOrder(items, String(mode ?? ""));
    return ok({ ...order, unit_costs: {} }, 201);
  } catch (e) {
    return fail(e);
  }
}

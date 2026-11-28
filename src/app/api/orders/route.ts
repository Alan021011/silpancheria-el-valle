import { body, fail, ok } from "@/lib/api/respond";
import type { OrderItem } from "@/lib/domain/types";
import { placeOrder, type Order } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

export async function POST(req: Request) {
  try {
    const { items, mode } = await body<{ items: OrderItem[]; mode: string }>(req);
    let order: Order | undefined;
    await getStore().update((s) => {
      const r = placeOrder(s, items ?? [], String(mode ?? ""), new Date().toISOString());
      order = r.order;
      return r.state;
    });
    return ok(order, 201);
  } catch (e) {
    return fail(e);
  }
}

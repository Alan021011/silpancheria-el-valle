import { clientToken } from "@/lib/api/client-token";
import { body, fail, ok } from "@/lib/api/respond";
import type { OrderItem } from "@/lib/domain/types";
import { cancelClientOrder, submitClientOrder } from "@/lib/state/orders";
import { getStore } from "@/lib/state/store";

export async function POST(req: Request) {
  try {
    const token = clientToken(req);
    const { items, notes } = await body<{ items: OrderItem[]; notes?: string }>(req);
    await getStore().update((s) => submitClientOrder(s, token, items ?? [], new Date().toISOString(), notes).state);
    return ok({ sent: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

/** Cancels the client's own order, only while it is still pending. */
export async function DELETE(req: Request) {
  try {
    const token = clientToken(req);
    const { order_id } = await body<{ order_id: string }>(req);
    await getStore().update((s) => cancelClientOrder(s, token, String(order_id)));
    return ok({ cancelled: true });
  } catch (e) {
    return fail(e);
  }
}

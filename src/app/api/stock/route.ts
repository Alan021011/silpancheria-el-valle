import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { DomainError } from "@/lib/state/model";
import { logWaste, receivePurchase } from "@/lib/state/stock";

interface Input {
  kind: "compra" | "merma";
  supply_id: string;
  /** g, ml or unid, as in the dataset. */
  qty: number;
  /** Purchases only: what was paid for the whole quantity. */
  total_bs?: number;
  /** Waste only. */
  reason?: string;
}

/** A purchase received or a waste entry. */
export async function POST(req: Request) {
  try {
    const { kind, supply_id, qty, total_bs, reason } = await body<Input>(req);
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin");
      if (kind === "compra") {
        const paid = total_bs === undefined ? undefined : Number(total_bs);
        return { state: receivePurchase(s, { supply_id, qty: Number(qty), total_bs: paid }, now), action: "compra", target: supply_id };
      }
      if (kind === "merma") {
        return { state: logWaste(s, { supply_id, qty: Number(qty), reason: String(reason ?? "") }, now), action: "merma", target: supply_id };
      }
      throw new DomainError("Movimiento desconocido");
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

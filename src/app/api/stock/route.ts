import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { DomainError } from "@/lib/state/model";
import { logWaste, receivePurchase, voidMovement } from "@/lib/state/stock";

interface Input {
  kind: "compra" | "merma" | "anular";
  /** Voiding only: the movement to undo. */
  id?: string;
  supply_id: string;
  /** g, ml or unid, as in the dataset. */
  qty: number;
  /** Purchases only: what was paid for the whole quantity. */
  total_bs?: number;
  /** Waste only. */
  reason?: string;
}

/** A purchase received, a waste entry, or undoing one of them. */
export async function POST(req: Request) {
  try {
    const { kind, id, supply_id, qty, total_bs, reason } = await body<Input>(req);
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin");
      if (kind === "compra") {
        const paid = total_bs === undefined ? undefined : Number(total_bs);
        return { state: receivePurchase(s, { supply_id, qty: Number(qty), total_bs: paid }, now), action: "compra", target: supply_id };
      }
      if (kind === "merma") {
        return { state: logWaste(s, { supply_id, qty: Number(qty), reason: String(reason ?? "") }, now), action: "merma", target: supply_id };
      }
      if (kind === "anular") {
        return { state: voidMovement(s, String(id), now), action: "anular_movimiento", target: String(id) };
      }
      throw new DomainError("Movimiento desconocido");
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

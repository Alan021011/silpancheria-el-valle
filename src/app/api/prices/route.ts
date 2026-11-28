import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { updateSupplyPrice } from "@/lib/state/admin";

/** Supplier price update. unit_price_bs is per g, ml or unid, as in the dataset. */
export async function POST(req: Request) {
  try {
    const { supply_id, unit_price_bs } = await body<{ supply_id: string; unit_price_bs: number }>(req);
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin");
      return { state: updateSupplyPrice(s, supply_id, Number(unit_price_bs), now), action: "precio_proveedor", target: supply_id };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

import { body, fail, ok } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/guard";
import { getStore } from "@/lib/state/store";

/** Supplier price update. unit_price_bs is per g, ml or unid, as in the dataset. */
export async function POST(req: Request) {
  const auth = requireRole(req, "admin");
  if (auth.denied) return auth.denied;
  try {
    const { supply_id, unit_price_bs } = await body<{ supply_id: string; unit_price_bs: number }>(req);
    await getStore().updatePrice(String(supply_id), Number(unit_price_bs));
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

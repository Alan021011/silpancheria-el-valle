import { body, fail, ok } from "@/lib/api/respond";
import { updateSupplyPrice } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Supplier price update. unit_price_bs is per g, ml or unid, as in the dataset. */
export async function POST(req: Request) {
  try {
    const { supply_id, unit_price_bs } = await body<{ supply_id: string; unit_price_bs: number }>(req);
    return ok(await getStore().update((s) => updateSupplyPrice(s, supply_id, Number(unit_price_bs), new Date().toISOString())));
  } catch (e) {
    return fail(e);
  }
}

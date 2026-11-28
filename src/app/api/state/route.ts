import { connection } from "next/server";
import { fail, ok } from "@/lib/api/respond";
import { requireActor } from "@/lib/api/staff";
import { staffView } from "@/lib/auth/actor";
import { catalog } from "@/lib/domain/catalog";
import { maxUnits } from "@/lib/domain/engine";
import { getStore } from "@/lib/state/store";

/** Live state for staff screens, cut down to what the role needs. */
export async function GET(req: Request) {
  await connection(); // live state: never prerender or cache
  try {
    const state = await getStore().read();
    // Units still possible per product: computed here so phones need no recipes.
    const available = Object.fromEntries(catalog.products.map((p) => [p.id, maxUnits(catalog, state.stock, p.id)]));
    return ok({ ...staffView(state, await requireActor(req)), available });
  } catch (e) {
    return fail(e);
  }
}

import { connection } from "next/server";
import { fail, ok } from "@/lib/api/respond";
import { sessionFrom } from "@/lib/auth/session";
import { getStore } from "@/lib/state/store";

export async function GET(req: Request) {
  await connection(); // live state: never prerender or cache
  try {
    const state = await getStore().read();
    if (sessionFrom(req)?.role === "admin") return ok(state);
    // Waiter and kitchen need orders and stock, not the admin's history or costs.
    return ok({
      ...state,
      priceLog: [],
      recommendations: [],
      orders: state.orders.map((o) => ({ ...o, unit_costs: {} })),
    });
  } catch (e) {
    return fail(e);
  }
}

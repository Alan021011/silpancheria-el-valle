import { connection } from "next/server";
import { ok } from "@/lib/api/respond";
import { isProtected, resolveActor } from "@/lib/auth/session";
import { staffWaiters } from "@/lib/domain/staff";
import { getStore } from "@/lib/state/store";

/** Public: who is signed in, whether PINs are in force, and the names the sign-in screens show. */
export async function GET(req: Request) {
  await connection();
  const locked = isProtected();
  const { settings } = await getStore().read();
  return ok({
    protected: locked,
    actor: locked ? await resolveActor(req) : null,
    restaurant: settings.restaurant,
    waiters: staffWaiters(settings.waiter_names),
  });
}

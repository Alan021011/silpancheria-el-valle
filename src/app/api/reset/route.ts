import { fail, ok } from "@/lib/api/respond";
import { requireActor } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { getStore } from "@/lib/state/store";

/** Restores the official initial data (used before each demo run). */
export async function POST(req: Request) {
  try {
    requireRole(await requireActor(req), "admin");
    await getStore().reset();
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

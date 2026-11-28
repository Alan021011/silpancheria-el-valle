import { fail, ok } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/guard";
import { getStore } from "@/lib/state/store";

/** Restores the official initial data (used before each demo run). */
export async function POST(req: Request) {
  const auth = requireRole(req, "admin");
  if (auth.denied) return auth.denied;
  try {
    await getStore().reset();
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

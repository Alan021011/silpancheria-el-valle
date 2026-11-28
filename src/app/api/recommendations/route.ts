import { fail, ok } from "@/lib/api/respond";
import { createRecommendation } from "@/lib/ai/recommend";
import { requireRole } from "@/lib/auth/guard";
import { getStore } from "@/lib/state/store";

export const maxDuration = 60;

/** Builds a new recommendation from the current state. Nothing is applied automatically. */
export async function POST(req: Request) {
  const auth = requireRole(req, "admin");
  if (auth.denied) return auth.denied;
  try {
    const store = getStore();
    const rec = await createRecommendation(await store.read(), new Date().toISOString());
    await store.addRecommendation(rec);
    return ok(rec, 201);
  } catch (e) {
    return fail(e);
  }
}

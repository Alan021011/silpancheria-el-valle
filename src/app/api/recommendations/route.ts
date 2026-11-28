import { createRecommendation } from "@/lib/ai/recommend";
import { fail, ok } from "@/lib/api/respond";
import { requireActor, staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { addRecommendation } from "@/lib/state/admin";
import { getStore } from "@/lib/state/store";

export const maxDuration = 60;

/** Builds a new recommendation from the current state. Nothing is applied until the admin approves. */
export async function POST(req: Request) {
  try {
    requireRole(await requireActor(req), "admin");
    const rec = await createRecommendation(await getStore().read(), new Date().toISOString());
    await staffUpdate(req, (s) => ({ state: addRecommendation(s, rec), action: "recomendacion", target: rec.id }));
    return ok(rec, 201);
  } catch (e) {
    return fail(e);
  }
}

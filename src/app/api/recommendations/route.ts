import { fail, ok } from "@/lib/api/respond";
import { createRecommendation } from "@/lib/ai/recommend";
import { addRecommendation } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

export const maxDuration = 60;

/** Builds a new recommendation from the current state. Nothing is applied until the admin approves. */
export async function POST() {
  try {
    const store = getStore();
    const rec = await createRecommendation(await store.read(), new Date().toISOString());
    await store.update((s) => addRecommendation(s, rec));
    return ok(rec, 201);
  } catch (e) {
    return fail(e);
  }
}

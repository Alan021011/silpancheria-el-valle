import { fail, ok } from "@/lib/api/respond";
import { getStore } from "@/lib/state/store";

/** Restores the official initial data (used before each demo run). */
export async function POST() {
  try {
    return ok(await getStore().reset());
  } catch (e) {
    return fail(e);
  }
}

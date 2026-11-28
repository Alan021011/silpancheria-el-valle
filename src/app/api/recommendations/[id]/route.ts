import { body, fail, ok } from "@/lib/api/respond";
import { DomainError, reviewRecommendation } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Human-in-the-loop decision on a recommendation. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { decision } = await body<{ decision: "approved" | "rejected" }>(req);
    if (decision !== "approved" && decision !== "rejected") throw new DomainError("Decisión inválida");
    return ok(await getStore().update((s) => reviewRecommendation(s, id, decision, new Date().toISOString())));
  } catch (e) {
    return fail(e);
  }
}

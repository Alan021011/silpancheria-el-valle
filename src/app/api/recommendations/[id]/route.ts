import { body, fail, ok } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/guard";
import { DomainError } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Human-in-the-loop decision on a recommendation, with an optional note. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = requireRole(req, "admin");
  if (auth.denied) return auth.denied;
  try {
    const { id } = await params;
    const { decision, note } = await body<{ decision: "approved" | "rejected"; note?: string }>(req);
    if (decision !== "approved" && decision !== "rejected") throw new DomainError("Decisión inválida");
    await getStore().reviewRecommendation(id, decision, String(note ?? "").slice(0, 500));
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

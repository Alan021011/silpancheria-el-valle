import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { reviewRecommendation } from "@/lib/state/admin";
import { DomainError } from "@/lib/state/model";

/** Human-in-the-loop decision on a recommendation. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { decision, note } = await body<{ decision: "approved" | "rejected"; note?: string }>(req);
    if (decision !== "approved" && decision !== "rejected") throw new DomainError("Decisión inválida");
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin");
      return { state: reviewRecommendation(s, id, decision, now, String(note ?? "")), action: `ia_${decision}`, target: id };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

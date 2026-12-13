import { fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireSessionAccess } from "@/lib/auth/actor";
import { DomainError } from "@/lib/state/model";
import { advanceCall } from "@/lib/state/tables";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await staffUpdate(req, (s, actor, now) => {
      const call = s.calls.find((c) => c.id === id);
      if (!call) throw new DomainError("Llamada no encontrada");
      requireSessionAccess(s, actor, call.session_id);
      return { state: advanceCall(s, id, now), action: "atender_llamada", target: id };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

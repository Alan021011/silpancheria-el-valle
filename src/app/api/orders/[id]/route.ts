import { body, fail, ok } from "@/lib/api/respond";
import { newSecrets, staffUpdate } from "@/lib/api/staff";
import { requireOrderAccess, requireRole } from "@/lib/auth/actor";
import type { Area, OrderItem, TicketStatus } from "@/lib/domain/types";
import { DomainError, type AppState, type RejectReason } from "@/lib/state/model";
import { advanceTicket, confirmOrder, deliverTicket, editPendingOrder, findOrder, rejectOrder, verifyOrder } from "@/lib/state/orders";
import { resetAccess, type VisitSecrets } from "@/lib/state/tables";

type Input =
  | { action: "advance"; area: Area; from?: TicketStatus } // kitchen or bar
  | { action: "deliver"; area: Area }
  | { action: "confirm" }
  | { action: "verify" }
  | { action: "edit"; items: OrderItem[]; notes?: string }
  | { action: "reject"; reason: RejectReason; disconnect?: boolean };

function apply(s: AppState, id: string, input: Input, now: string, secrets: VisitSecrets): AppState {
  switch (input.action) {
    case "advance":
      return advanceTicket(s, id, input.area, now, input.from);
    case "deliver":
      return deliverTicket(s, id, input.area, now);
    case "confirm":
      return confirmOrder(s, id, now);
    case "verify":
      return verifyOrder(s, id);
    case "edit":
      return editPendingOrder(s, id, input.items ?? [], input.notes ?? "");
    case "reject": {
      const rejected = rejectOrder(s, id, input.reason);
      const sessionId = findOrder(rejected, id).session_id;
      // Suspicious order: also throw every phone out of the visit.
      return input.disconnect && sessionId ? resetAccess(rejected, sessionId, secrets) : rejected;
    }
    default:
      throw new DomainError("Acción inválida");
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = await body<Input>(req);
    if ((input.action === "advance" || input.action === "deliver") && input.area !== "Cocina" && input.area !== "Barra")
      throw new DomainError("Área inválida");
    const secrets = newSecrets();
    await staffUpdate(req, (s, actor, now) => {
      if (input.action === "advance") requireRole(actor, "admin", "kitchen");
      else requireOrderAccess(s, actor, id);
      return { state: apply(s, id, input, now, secrets), action: input.action, target: id };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

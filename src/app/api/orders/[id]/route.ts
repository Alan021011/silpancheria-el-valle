import { body, fail, ok } from "@/lib/api/respond";
import { requireRole } from "@/lib/auth/guard";
import type { Area, TicketStatus } from "@/lib/domain/types";
import { DomainError } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Advances the ticket of one area (Cocina or Barra) to its next status. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = requireRole(req, "admin", "cocinero");
  if (auth.denied) return auth.denied;
  try {
    const { id } = await params;
    const { area, from } = await body<{ area: Area; from?: TicketStatus }>(req);
    if (area !== "Cocina" && area !== "Barra") throw new DomainError("Área inválida");
    await getStore().advanceTicket(id, area, from);
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

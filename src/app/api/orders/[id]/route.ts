import { body, fail, ok } from "@/lib/api/respond";
import type { Area } from "@/lib/domain/types";
import { advanceTicket, DomainError } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** Advances the ticket of one area (Cocina or Barra) to its next status. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { area } = await body<{ area: Area }>(req);
    if (area !== "Cocina" && area !== "Barra") throw new DomainError("Área inválida");
    return ok(await getStore().update((s) => advanceTicket(s, id, area, new Date().toISOString())));
  } catch (e) {
    return fail(e);
  }
}

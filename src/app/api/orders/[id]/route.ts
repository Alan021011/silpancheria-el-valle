import { body, fail, ok } from "@/lib/api/respond";
import type { Area } from "@/lib/domain/types";
import { advanceTicket, confirmOrder, deliverTicket, DomainError, rejectOrder } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

type Action =
  | { action: "advance"; area: Area } // kitchen or bar
  | { action: "deliver"; area: Area } // waiter
  | { action: "confirm" } // waiter
  | { action: "reject"; reason: string }; // waiter

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = await body<Action>(req);
    if ((input.action === "advance" || input.action === "deliver") && input.area !== "Cocina" && input.area !== "Barra")
      throw new DomainError("Área inválida");
    const now = new Date().toISOString();
    return ok(
      await getStore().update((s) => {
        switch (input.action) {
          case "advance":
            return advanceTicket(s, id, input.area, now);
          case "deliver":
            return deliverTicket(s, id, input.area, now);
          case "confirm":
            return confirmOrder(s, id, now);
          case "reject":
            return rejectOrder(s, id, String(input.reason ?? ""));
          default:
            throw new DomainError("Acción inválida");
        }
      }),
    );
  } catch (e) {
    return fail(e);
  }
}

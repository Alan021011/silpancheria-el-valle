import { randomInt } from "node:crypto";
import { body, fail, ok } from "@/lib/api/respond";
import { closeTable, DomainError, renewCode } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { action } = await body<{ action: "close" | "renew" }>(req);
    if (action === "close") return ok(await getStore().update((s) => closeTable(s, id, new Date().toISOString())));
    if (action === "renew") {
      const code = String(randomInt(0, 10000)).padStart(4, "0");
      return ok(await getStore().update((s) => renewCode(s, id, code)));
    }
    throw new DomainError("Acción inválida");
  } catch (e) {
    return fail(e);
  }
}

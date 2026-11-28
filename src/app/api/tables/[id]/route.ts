import { body, fail, ok } from "@/lib/api/respond";
import { newSecrets, staffUpdate } from "@/lib/api/staff";
import { requireSessionAccess } from "@/lib/auth/actor";
import { DomainError } from "@/lib/state/model";
import { closeTable, renewCode, resetAccess } from "@/lib/state/tables";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { action } = await body<{ action: "close" | "renew" | "disconnect" }>(req);
    const secrets = newSecrets();
    await staffUpdate(req, (s, actor, now) => {
      requireSessionAccess(s, actor, id);
      if (action === "close") return { state: closeTable(s, id, now), action: "cerrar_mesa", target: id };
      if (action === "renew") return { state: renewCode(s, id, secrets.code), action: "codigo_nuevo", target: id };
      if (action === "disconnect") return { state: resetAccess(s, id, secrets), action: "desconectar_celulares", target: id };
      throw new DomainError("Acción inválida");
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

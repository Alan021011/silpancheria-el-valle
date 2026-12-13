import { connection } from "next/server";
import { body, fail, ok } from "@/lib/api/respond";
import { requireActor } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { localDay } from "@/lib/domain/insights";
import { addAudit } from "@/lib/state/admin";
import { exportBackup, parseBackup } from "@/lib/state/backup";
import { getStore } from "@/lib/state/store";

/** Downloads all the data as a file. */
export async function GET(req: Request) {
  await connection();
  try {
    requireRole(await requireActor(req), "admin");
    const state = await getStore().read();
    return new Response(JSON.stringify(exportBackup(state)), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="silpancheria-respaldo-${localDay(new Date().toISOString())}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return fail(e);
  }
}

/** Replaces the data with an uploaded backup. The current data is copied first. */
export async function POST(req: Request) {
  try {
    const actor = await requireActor(req);
    requireRole(actor, "admin");
    const restored = parseBackup(await body<unknown>(req));
    await getStore().restore(addAudit(restored, { at: new Date().toISOString(), actor: actor.id, action: "restaurar_respaldo", target: "datos" }));
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

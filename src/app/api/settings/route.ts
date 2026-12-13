import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { updateSettings, type SettingsInput } from "@/lib/state/settings";

/** Admin changes the restaurant's name, tables, waiter names or sale prices. */
export async function POST(req: Request) {
  try {
    const input = await body<SettingsInput>(req);
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin");
      return { state: updateSettings(s, input ?? {}, now), action: "configurar", target: Object.keys(input ?? {}).join(", ") };
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

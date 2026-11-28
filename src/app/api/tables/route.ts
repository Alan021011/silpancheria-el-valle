import { body, fail, ok } from "@/lib/api/respond";
import { newSecrets, staffUpdate } from "@/lib/api/staff";
import { requireTable } from "@/lib/auth/actor";
import { openTable } from "@/lib/state/tables";

/** Opens a table visit; code and token are generated on the server. */
export async function POST(req: Request) {
  try {
    const table = Number((await body<{ table: number }>(req)).table);
    const secrets = newSecrets();
    await staffUpdate(req, (s, actor, now) => {
      requireTable(s, actor, table);
      return { state: openTable(s, { table, ...secrets }, now), action: "abrir_mesa", target: `Mesa ${table}` };
    });
    return ok({ ok: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

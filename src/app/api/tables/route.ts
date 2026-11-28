import { randomInt, randomUUID } from "node:crypto";
import { body, fail, ok } from "@/lib/api/respond";
import { openTable } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** The waiter opens a table visit; code and token are generated on the server. */
export async function POST(req: Request) {
  try {
    const { table, waiter } = await body<{ table: number; waiter: string }>(req);
    const input = {
      table: Number(table),
      waiter: String(waiter ?? ""),
      code: String(randomInt(0, 10000)).padStart(4, "0"),
      token: randomUUID(),
    };
    return ok(await getStore().update((s) => openTable(s, input, new Date().toISOString())), 201);
  } catch (e) {
    return fail(e);
  }
}

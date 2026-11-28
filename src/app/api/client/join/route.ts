import { body, fail, ok } from "@/lib/api/respond";
import { DomainError, joinTable } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

/** The client types the table code and receives the visit token. */
export async function POST(req: Request) {
  try {
    const { table, code } = await body<{ table: number; code: string }>(req);
    let token: string | null = null;
    let error: string | undefined;
    await getStore().update((s) => {
      const r = joinTable(s, Number(table), String(code ?? ""));
      token = r.token;
      error = r.error;
      return r.state;
    });
    if (!token) throw new DomainError(error ?? "No se pudo entrar");
    return ok({ token });
  } catch (e) {
    return fail(e);
  }
}

import { clientToken } from "@/lib/api/client-token";
import { body, fail, ok } from "@/lib/api/respond";
import { callWaiter, type CallReason } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

export async function POST(req: Request) {
  try {
    const token = clientToken(req);
    const { reason } = await body<{ reason: CallReason }>(req);
    await getStore().update((s) => callWaiter(s, token, reason, new Date().toISOString()));
    return ok({ called: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

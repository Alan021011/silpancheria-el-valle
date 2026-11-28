import { clientToken } from "@/lib/api/client-token";
import { body, fail, ok } from "@/lib/api/respond";
import type { CallReason, PayMethod } from "@/lib/state/model";
import { getStore } from "@/lib/state/store";
import { callWaiter } from "@/lib/state/tables";

export async function POST(req: Request) {
  try {
    const token = clientToken(req);
    const { reason, pay_with } = await body<{ reason: CallReason; pay_with?: PayMethod | null }>(req);
    await getStore().update((s) => callWaiter(s, token, reason, new Date().toISOString(), pay_with ?? null));
    return ok({ called: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

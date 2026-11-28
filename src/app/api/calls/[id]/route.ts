import { fail, ok } from "@/lib/api/respond";
import { advanceCall } from "@/lib/state/state";
import { getStore } from "@/lib/state/store";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return ok(await getStore().update((s) => advanceCall(s, id)));
  } catch (e) {
    return fail(e);
  }
}

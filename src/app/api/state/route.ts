import { ok } from "@/lib/api/respond";
import { getStore } from "@/lib/state/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(await getStore().read());
}

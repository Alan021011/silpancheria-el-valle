import { connection } from "next/server";
import { clientToken } from "@/lib/api/client-token";
import { fail, ok } from "@/lib/api/respond";
import { clientView } from "@/lib/state/client-view";
import { getStore } from "@/lib/state/store";

export async function GET(req: Request) {
  await connection(); // live data: never prerender or cache
  try {
    return ok(clientView(await getStore().read(), clientToken(req)));
  } catch (e) {
    return fail(e);
  }
}

import { connection } from "next/server";
import { fail, ok } from "@/lib/api/respond";
import { requireActor } from "@/lib/api/staff";
import { staffView } from "@/lib/auth/actor";
import { getStore } from "@/lib/state/store";

/** Live state for staff screens, cut down to what the role needs. */
export async function GET(req: Request) {
  await connection(); // live state: never prerender or cache
  try {
    return ok(staffView(await getStore().read(), await requireActor(req)));
  } catch (e) {
    return fail(e);
  }
}

import { connection } from "next/server";
import { ok } from "@/lib/api/respond";
import { getStore } from "@/lib/state/store";

export async function GET() {
  await connection(); // live state: never prerender or cache
  return ok(await getStore().read());
}

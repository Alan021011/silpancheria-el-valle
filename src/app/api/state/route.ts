import { connection } from "next/server";
import { ok } from "@/lib/api/respond";
import { getStore } from "@/lib/state/store";

/** Full state for staff screens. Visit tokens never leave the server from here. */
export async function GET() {
  await connection(); // live state: never prerender or cache
  const state = await getStore().read();
  return ok({ ...state, sessions: state.sessions.map((s) => ({ ...s, token: "" })) });
}

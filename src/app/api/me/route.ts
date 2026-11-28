import { connection } from "next/server";
import { ok } from "@/lib/api/respond";
import { isProtected, resolveActor } from "@/lib/auth/session";

/** Tells a screen who is signed in and whether PINs are in force. */
export async function GET(req: Request) {
  await connection();
  const locked = isProtected();
  return ok({ protected: locked, actor: locked ? await resolveActor(req) : null });
}

import { connection } from "next/server";
import { ok } from "@/lib/api/respond";
import { sessionFrom } from "@/lib/auth/session";

export async function GET(req: Request) {
  await connection();
  const s = sessionFrom(req);
  return ok(s ? { email: s.email, role: s.role } : null);
}

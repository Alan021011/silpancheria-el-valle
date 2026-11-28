import { sessionCookie } from "@/lib/auth/session";

export async function POST(req: Request) {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie("", req, 0) } });
}

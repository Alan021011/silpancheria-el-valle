import { body, fail } from "@/lib/api/respond";
import { createToken, sessionCookie } from "@/lib/auth/session";
import { authenticate } from "@/lib/auth/users";

export async function POST(req: Request) {
  try {
    const { email, password } = await body<{ email: string; password: string }>(req);
    const user = await authenticate(String(email ?? ""), String(password ?? ""));
    if (!user) return Response.json({ error: "Correo o contraseña incorrectos" }, { status: 401 });
    return Response.json(user, { headers: { "Set-Cookie": sessionCookie(createToken(user.email, user.role), req) } });
  } catch (e) {
    return fail(e);
  }
}

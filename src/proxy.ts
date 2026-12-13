// With PINs configured, each role reaches only its own screens and APIs. The
// route handlers check the finer rules (which table, which action). Public:
// the table pages (/m/*) with their dish photos, the client API, sign-in and /api/me.
import { NextResponse, type NextRequest } from "next/server";
import type { Role } from "./lib/auth/actor";
import { isProtected, readSession, SESSION_COOKIE } from "./lib/auth/session";

const ALLOWED: Record<Exclude<Role, "admin">, RegExp> = {
  waiter: /^\/(mesero(\/|$)|api\/(state$|orders(\/|$)|tables(\/|$)|calls\/|bills$))/,
  kitchen: /^\/((cocina|barra)(\/|$)|api\/(state$|orders\/))/,
};

export async function proxy(req: NextRequest) {
  if (!isProtected()) return NextResponse.next();
  const path = req.nextUrl.pathname;
  const actor = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (actor && (actor.role === "admin" || ALLOWED[actor.role].test(path))) return NextResponse.next();
  if (path.startsWith("/api/")) return Response.json({ error: "No tienes acceso" }, { status: actor ? 403 : 401 });
  const login = new URL("/ingreso", req.url);
  login.searchParams.set("next", path);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/mesero/:path*", "/cocina/:path*", "/barra/:path*", "/admin/:path*", "/api/((?!client/|photos/|staff-login|me$).*)"],
};

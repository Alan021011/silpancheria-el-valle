// Keeps clients out of the staff screens and APIs. Public: the table pages
// (/m/*), the client API and the staff login.
import { NextResponse, type NextRequest } from "next/server";
import { pinDigest, STAFF_COOKIE } from "./lib/api/staff-auth";

export async function proxy(req: NextRequest) {
  const pin = process.env.STAFF_PIN;
  if (!pin) return NextResponse.next();
  if (req.cookies.get(STAFF_COOKIE)?.value === (await pinDigest(pin))) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return Response.json({ error: "Solo personal" }, { status: 401 });
  const login = new URL("/ingreso", req.url);
  login.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/mesero/:path*", "/cocina/:path*", "/barra/:path*", "/admin/:path*", "/api/((?!client/|staff-login).*)"],
};

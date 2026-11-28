// Redirects protected pages to the login screen. API routes check roles themselves.
import { NextResponse, type NextRequest } from "next/server";
import { sessionFrom, type Role } from "@/lib/auth/session";

const PAGES: Record<string, Role[]> = {
  "/admin": ["admin"],
  "/cocina": ["admin", "cocinero"],
  "/barra": ["admin", "cocinero"],
};

export function proxy(request: NextRequest) {
  const roles = PAGES[request.nextUrl.pathname];
  const session = sessionFrom(request);
  if (!roles || (session && roles.includes(session.role))) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/admin", "/cocina", "/barra"] };

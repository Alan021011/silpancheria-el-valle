// Authorization for API routes. This is the real check; the proxy only redirects pages.
import { sessionFrom, type Role, type Session } from "./session";

export function requireRole(req: Request, ...roles: Role[]): { session: Session; denied?: never } | { denied: Response; session?: never } {
  const session = sessionFrom(req);
  if (!session) return { denied: Response.json({ error: "Inicie sesión" }, { status: 401 }) };
  if (!roles.includes(session.role)) return { denied: Response.json({ error: "Su usuario no tiene permiso" }, { status: 403 }) };
  return { session };
}

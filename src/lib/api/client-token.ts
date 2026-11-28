// The visit token travels in a header so it never ends up in URLs or logs.
import { DomainError } from "../state/state";

export function clientToken(req: Request): string {
  const token = req.headers.get("x-table-token");
  if (!token) throw new DomainError("Falta el acceso a la mesa");
  return token;
}

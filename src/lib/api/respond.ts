// Shared helpers for route handlers.
import { ForbiddenError } from "../auth/actor";
import { DomainError } from "../state/model";

export function ok(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export class UnauthorizedError extends DomainError {}

export function fail(e: unknown) {
  if (e instanceof DomainError) {
    const status = e instanceof UnauthorizedError ? 401 : e instanceof ForbiddenError ? 403 : 400;
    return Response.json({ error: e.message, details: e.details }, { status });
  }
  console.error(e);
  return Response.json({ error: "Error interno" }, { status: 500 });
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new DomainError("JSON inválido");
  }
}

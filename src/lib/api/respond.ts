// Shared helpers for route handlers.
import { DomainError } from "../state/state";

export function ok(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(e: unknown) {
  if (e instanceof DomainError) return Response.json({ error: e.message, details: e.details }, { status: 400 });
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

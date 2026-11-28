// Every staff change goes through here: identify the actor, apply a pure
// transition (which checks permissions on the latest state) and log it.
import { randomInt, randomUUID } from "node:crypto";
import type { Actor } from "../auth/actor";
import { resolveActor } from "../auth/session";
import { addAudit } from "../state/admin";
import type { AppState } from "../state/model";
import { getStore } from "../state/store";
import type { VisitSecrets } from "../state/tables";
import { UnauthorizedError } from "./respond";

export async function requireActor(req: Request): Promise<Actor> {
  const actor = await resolveActor(req);
  if (!actor) throw new UnauthorizedError("Inicia sesión para continuar");
  return actor;
}

export interface Change {
  state: AppState;
  action: string;
  target: string;
}

export async function staffUpdate(req: Request, fn: (s: AppState, actor: Actor, now: string) => Change): Promise<void> {
  const actor = await requireActor(req);
  await getStore().update((s) => {
    const now = new Date().toISOString();
    const change = fn(s, actor, now);
    return addAudit(change.state, { at: now, actor: actor.id, action: change.action, target: change.target });
  });
}

export const newCode = () => String(randomInt(0, 10000)).padStart(4, "0");

export const newSecrets = (): VisitSecrets => ({ code: newCode(), token: randomUUID() });

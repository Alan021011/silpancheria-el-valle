import { cookies } from "next/headers";
import { body, fail, ok } from "@/lib/api/respond";
import { lockedFor, pinFailed, pinSucceeded } from "@/lib/auth/lockout";
import { checkPin, SESSION_COOKIE, sessionValue } from "@/lib/auth/session";
import { demoWaiters } from "@/lib/domain/staff";
import { DomainError } from "@/lib/state/model";

/** Starts a shift: one PIN per person. */
export async function POST(req: Request) {
  try {
    const { identity, pin } = await body<{ identity: string; pin: string }>(req);
    const who = String(identity);
    const wait = lockedFor(who);
    if (wait) throw new DomainError(`Demasiados intentos. Espera ${wait} segundos.`);
    const actor = checkPin(who, String(pin));
    if (!actor) {
      // Only real identities are counted, so made-up ones cannot fill the memory.
      if (who === "admin" || who === "kitchen" || demoWaiters.some((w) => w.id === who)) pinFailed(who);
      await new Promise((r) => setTimeout(r, 800)); // slows down guessing
      throw new DomainError("PIN incorrecto");
    }
    pinSucceeded(who);
    (await cookies()).set(SESSION_COOKIE, await sessionValue(actor), {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(req.url).protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return ok({ actor });
  } catch (e) {
    return fail(e);
  }
}

/** Ends the shift on this device. */
export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return ok({ ok: true });
}

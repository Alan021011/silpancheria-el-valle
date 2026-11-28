import { cookies } from "next/headers";
import { body, fail, ok } from "@/lib/api/respond";
import { checkPin, SESSION_COOKIE, sessionValue } from "@/lib/auth/session";
import { DomainError } from "@/lib/state/model";

/** Starts a shift: one PIN per person. */
export async function POST(req: Request) {
  try {
    const { identity, pin } = await body<{ identity: string; pin: string }>(req);
    const actor = checkPin(String(identity), String(pin));
    if (!actor) {
      await new Promise((r) => setTimeout(r, 800)); // slows down guessing
      throw new DomainError("PIN incorrecto");
    }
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

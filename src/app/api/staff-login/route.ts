import { cookies } from "next/headers";
import { body, fail, ok } from "@/lib/api/respond";
import { pinDigest, STAFF_COOKIE } from "@/lib/api/staff-auth";
import { DomainError } from "@/lib/state/state";

export async function POST(req: Request) {
  try {
    const { pin } = await body<{ pin: string }>(req);
    const expected = process.env.STAFF_PIN;
    if (!expected || String(pin) !== expected) {
      await new Promise((r) => setTimeout(r, 800)); // slows down guessing
      throw new DomainError("PIN incorrecto");
    }
    (await cookies()).set(STAFF_COOKIE, await pinDigest(expected), {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(req.url).protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

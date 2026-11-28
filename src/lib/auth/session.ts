// PINs per person and a signed session cookie. With no PIN configured the app
// runs in open demo mode, meant only for the developer's own machine.
import { ADMIN, KITCHEN, waiterActor, type Actor } from "./actor";

export const SESSION_COOKIE = "staff";
/** Demo mode only: lets one browser tab act as a given waiter. */
export const DEMO_WAITER_HEADER = "x-demo-waiter";

export function pinConfig() {
  const waiters: Record<string, string> = {};
  for (const pair of (process.env.WAITER_PINS ?? "").split(",")) {
    const [id, pin] = pair.split(":").map((x) => x?.trim());
    if (id && pin) waiters[id] = pin;
  }
  return { admin: process.env.ADMIN_PIN?.trim() ?? "", kitchen: process.env.KITCHEN_PIN?.trim() ?? "", waiters };
}

export function isProtected(): boolean {
  const c = pinConfig();
  return Boolean(c.admin || c.kitchen || Object.keys(c.waiters).length);
}

/** Returns the actor when the PIN is right for that identity. */
export function checkPin(identity: string, pin: string): Actor | null {
  const c = pinConfig();
  const expected = identity === "admin" ? c.admin : identity === "kitchen" ? c.kitchen : c.waiters[identity];
  if (!expected || pin !== expected) return null;
  return identity === "admin" ? ADMIN : identity === "kitchen" ? KITCHEN : waiterActor(identity);
}

const encoder = new TextEncoder();

async function sign(payload: string): Promise<string> {
  const secret = process.env.AUTH_SECRET || JSON.stringify(pinConfig());
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sessionValue(actor: Actor): Promise<string> {
  const payload = `${actor.role}.${actor.id}`;
  return `${payload}.${await sign(payload)}`;
}

export async function readSession(value: string | undefined): Promise<Actor | null> {
  const [role, id, mac] = (value ?? "").split(".");
  if (!role || !id || !mac || mac !== (await sign(`${role}.${id}`))) return null;
  if (role === "admin") return ADMIN;
  if (role === "kitchen") return KITCHEN;
  return role === "waiter" ? waiterActor(id) : null;
}

function cookieValue(req: Request, name: string): string | undefined {
  return req.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** Protected mode trusts only the signed cookie. */
export async function resolveActor(req: Request): Promise<Actor | null> {
  if (isProtected()) return readSession(cookieValue(req, SESSION_COOKIE));
  const demo = req.headers.get(DEMO_WAITER_HEADER);
  return (demo && waiterActor(demo)) || ADMIN;
}

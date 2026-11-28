// Signed session cookie (HMAC). Server only.
import { createHmac, timingSafeEqual } from "node:crypto";

export type Role = "admin" | "cocinero";
export interface Session {
  email: string;
  role: Role;
  exp: number; // epoch seconds
}

export const COOKIE = "sv_session";
export const MAX_AGE = 60 * 60 * 12;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("Falta AUTH_SECRET (ejecute: npm run setup:users)");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function createToken(email: string, role: Role, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ email, role, exp: Math.floor(now / 1000) + MAX_AGE })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined, now = Date.now()): Session | null {
  if (!token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  try {
    const expected = Buffer.from(sign(payload));
    const got = Buffer.from(mac);
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    return s.exp * 1000 > now && (s.role === "admin" || s.role === "cocinero") ? s : null;
  } catch {
    return null;
  }
}

export function sessionFrom(req: Request): Session | null {
  const match = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return readToken(match?.[1]);
}

export function sessionCookie(token: string, req: Request, maxAge = MAX_AGE): string {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

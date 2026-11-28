import { beforeAll, describe, expect, it } from "vitest";
import { requireRole } from "./guard";
import { COOKIE, createToken, readToken } from "./session";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-only-secret-0123456789-0123456789";
});

const withCookie = (token: string) => new Request("http://localhost/api", { headers: { cookie: `${COOKIE}=${token}` } });

describe("session", () => {
  it("round-trips a signed token and expires it", () => {
    const t = createToken("a@x.test", "admin", 0);
    expect(readToken(t, 1000)?.role).toBe("admin");
    expect(readToken(t, 13 * 3600 * 1000)).toBeNull();
  });

  it("rejects a forged role", () => {
    const [, mac] = createToken("c@x.test", "cocinero").split(".");
    const forged = Buffer.from(JSON.stringify({ email: "c@x.test", role: "admin", exp: 4102444800 })).toString("base64url");
    expect(readToken(`${forged}.${mac}`)).toBeNull();
  });

  it("keeps the cook out of admin actions", () => {
    expect(requireRole(withCookie(createToken("c@x.test", "cocinero")), "admin").denied?.status).toBe(403);
    expect(requireRole(new Request("http://localhost/api"), "admin").denied?.status).toBe(401);
  });
});

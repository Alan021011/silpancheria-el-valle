import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pinDigest } from "./lib/api/staff-auth";
import { config, proxy } from "./proxy";

const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, url });
const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost${path}`, cookie ? { headers: { cookie } } : undefined);

describe("which routes the staff PIN guards", () => {
  it("guards staff screens and staff APIs", () => {
    for (const url of ["/mesero", "/cocina", "/barra", "/admin", "/api/state", "/api/orders", "/api/tables", "/api/reset", "/api/prices"])
      expect(guarded(url), url).toBe(true);
  });

  it("leaves the client menu, client API and staff login public", () => {
    for (const url of ["/m/3", "/api/client/session", "/api/client/join", "/api/staff-login", "/ingreso"])
      expect(guarded(url), url).toBe(false);
  });
});

describe("staff PIN check", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("blocks without the cookie: 401 for APIs, redirect for screens", async () => {
    vi.stubEnv("STAFF_PIN", "test-pin");
    expect((await proxy(request("/api/state"))).status).toBe(401);
    expect((await proxy(request("/admin"))).headers.get("location")).toContain("/ingreso?next=%2Fadmin");
    expect((await proxy(request("/api/state", "staff=forged"))).status).toBe(401);
  });

  it("lets staff through with the right cookie", async () => {
    vi.stubEnv("STAFF_PIN", "test-pin");
    const res = await proxy(request("/admin", `staff=${await pinDigest("test-pin")}`));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

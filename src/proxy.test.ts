import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN, KITCHEN, waiterActor } from "./lib/auth/actor";
import { checkPin, sessionValue } from "./lib/auth/session";
import { config, proxy } from "./proxy";

const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, url });
const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost${path}`, cookie ? { headers: { cookie: `staff=${cookie}` } } : undefined);
const passes = async (path: string, cookie: string) => (await proxy(request(path, cookie))).headers.get("x-middleware-next") === "1";

describe("which routes are guarded", () => {
  it("guards staff screens and staff APIs", () => {
    for (const url of ["/mesero", "/cocina", "/barra", "/admin", "/api/state", "/api/orders", "/api/bills", "/api/assignments", "/api/reset"])
      expect(guarded(url), url).toBe(true);
  });

  it("leaves the client menu, client API and sign-in public", () => {
    for (const url of ["/m/3", "/api/client/session", "/api/client/join", "/api/staff-login", "/api/me", "/ingreso"])
      expect(guarded(url), url).toBe(false);
  });
});

describe("roles", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_PIN", "test-admin");
    vi.stubEnv("KITCHEN_PIN", "test-kitchen");
    vi.stubEnv("WAITER_PINS", "carlos:test-carlos,lucia:test-lucia");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts only each person's own PIN", () => {
    expect(checkPin("carlos", "test-carlos")).toEqual(waiterActor("carlos"));
    expect(checkPin("carlos", "test-lucia")).toBeNull();
    expect(checkPin("marco", "")).toBeNull();
    expect(checkPin("admin", "test-admin")).toEqual(ADMIN);
  });

  it("blocks without a valid cookie: 401 for APIs, redirect for screens", async () => {
    expect((await proxy(request("/api/state"))).status).toBe(401);
    expect((await proxy(request("/api/state", "admin.admin.forged"))).status).toBe(401);
    expect((await proxy(request("/admin"))).headers.get("location")).toContain("/ingreso?next=%2Fadmin");
  });

  it("keeps a waiter out of admin screens and APIs", async () => {
    const cookie = await sessionValue(waiterActor("carlos")!);
    for (const path of ["/mesero", "/api/state", "/api/orders", "/api/orders/PED-101", "/api/tables", "/api/bills"])
      expect(await passes(path, cookie), path).toBe(true);
    for (const path of ["/admin", "/api/assignments", "/api/prices", "/api/reset", "/api/recommendations"])
      expect(await passes(path, cookie), path).toBe(false);
  });

  it("limits the kitchen to its boards and ticket updates", async () => {
    const cookie = await sessionValue(KITCHEN);
    for (const path of ["/cocina", "/barra", "/api/state", "/api/orders/PED-101"]) expect(await passes(path, cookie), path).toBe(true);
    for (const path of ["/mesero", "/admin", "/api/orders", "/api/bills"]) expect(await passes(path, cookie), path).toBe(false);
  });

  it("lets the admin everywhere", async () => {
    const cookie = await sessionValue(ADMIN);
    for (const path of ["/admin", "/mesero", "/api/reset"]) expect(await passes(path, cookie), path).toBe(true);
  });

  it("rejects a cookie edited to claim another role", async () => {
    const [, , mac] = (await sessionValue(waiterActor("carlos")!)).split(".");
    expect(await passes("/admin", `admin.admin.${mac}`)).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/staff-login/route";
import { lockedFor, MAX_PIN_FAILURES, PIN_LOCK_MS, pinFailed, pinSucceeded } from "./lockout";

describe("wrong PINs", () => {
  it("locks that person for a while after several mistakes, and no one else", () => {
    for (let i = 1; i < MAX_PIN_FAILURES; i++) pinFailed("admin", 0);
    expect(lockedFor("admin", 0)).toBe(0);
    pinFailed("admin", 0);
    expect(lockedFor("admin", 0)).toBe(PIN_LOCK_MS / 1000);
    expect(lockedFor("kitchen", 0)).toBe(0);
    expect(lockedFor("admin", PIN_LOCK_MS)).toBe(0);
    pinFailed("admin", PIN_LOCK_MS);
    expect(lockedFor("admin", PIN_LOCK_MS)).toBeGreaterThan(0);
    pinSucceeded("admin");
    expect(lockedFor("admin", PIN_LOCK_MS)).toBe(0);
  });
});

describe("sign-in", () => {
  it("stops checking the PIN after several wrong ones", async () => {
    vi.stubEnv("KITCHEN_PIN", "test-pin");
    const tryPin = async (pin: string) => {
      const req = new Request("http://localhost/api/staff-login", { method: "POST", body: JSON.stringify({ identity: "kitchen", pin }) });
      return ((await (await POST(req)).json()) as { error: string }).error;
    };
    for (let i = 0; i < MAX_PIN_FAILURES; i++) expect(await tryPin("wrong")).toBe("PIN incorrecto");
    // Even the right PIN waits now.
    expect(await tryPin("test-pin")).toContain("Demasiados intentos");
    vi.unstubAllEnvs();
    pinSucceeded("kitchen");
  }, 20_000);
});

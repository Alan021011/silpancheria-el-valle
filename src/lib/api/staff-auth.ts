// Optional staff PIN. Set STAFF_PIN before exposing the app beyond your laptop;
// without it every screen is open (local development).
export const STAFF_COOKIE = "staff";

export async function pinDigest(pin: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`silpancheria:${pin}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Creates the staff PINs in .env.local (random, never committed).
// Keeps any value already there. Admin, kitchen and the three demo waiters.
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".env.local";
let text = existsSync(file) ? readFileSync(file, "utf8") : "";
const pin = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const wanted = {
  AUTH_SECRET: () => randomBytes(32).toString("hex"),
  ADMIN_PIN: pin,
  KITCHEN_PIN: pin,
  WAITER_PINS: () => ["carlos", "lucia", "marco"].map((id) => `${id}:${pin()}`).join(","),
};
let added = 0;
for (const [key, make] of Object.entries(wanted)) {
  if (new RegExp(`^${key}=.+$`, "m").test(text)) continue;
  const line = `${key}=${make()}`;
  text = new RegExp(`^${key}=$`, "m").test(text)
    ? text.replace(new RegExp(`^${key}=$`, "m"), line)
    : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  added++;
}
if (added) writeFileSync(file, text);
console.log(added ? `Listo. Abra ${file} para ver los PIN.` : `Los PIN ya existen en ${file}.`);

// Creates the two local demo users in .env.local with random passwords.
// Keeps anything already in the file. .env.local is ignored by git.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".env.local";
const current = existsSync(file) ? readFileSync(file, "utf8") : "";
const wanted = {
  AUTH_SECRET: () => randomBytes(32).toString("hex"),
  ADMIN_EMAIL: () => "admin@elvalle.test",
  ADMIN_PASSWORD: () => randomBytes(6).toString("base64url"),
  COOK_EMAIL: () => "cocina@elvalle.test",
  COOK_PASSWORD: () => randomBytes(6).toString("base64url"),
};
const missing = Object.entries(wanted).filter(([k]) => !new RegExp(`^${k}=.+`, "m").test(current));
if (missing.length) {
  const added = missing.map(([k, make]) => `${k}=${make()}`).join("\n");
  writeFileSync(file, `${current}${current && !current.endsWith("\n") ? "\n" : ""}${added}\n`);
}
console.log(missing.length ? `Listo. Abra ${file} para ver los usuarios y contraseñas.` : `Los usuarios ya existen en ${file}.`);

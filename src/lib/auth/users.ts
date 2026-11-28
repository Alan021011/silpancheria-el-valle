// Who can sign in. With Supabase configured, users live in Supabase Auth and the
// role comes from app_metadata.role. Without it (local demo), two users come from .env.local.
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfigured } from "../state/supabase-config";
import type { Role } from "./session";

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export async function authenticate(email: string, password: string): Promise<{ email: string; role: Role } | null> {
  const mail = email.trim().toLowerCase();
  if (!mail || !password) return null;

  if (supabaseConfigured()) {
    const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: mail, password });
    const role = data.user?.app_metadata?.role;
    if (error || (role !== "admin" && role !== "cocinero")) return null;
    return { email: mail, role };
  }

  const local: [Role, string | undefined, string | undefined][] = [
    ["admin", process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD],
    ["cocinero", process.env.COOK_EMAIL, process.env.COOK_PASSWORD],
  ];
  for (const [role, e, p] of local) {
    if (e && p && mail === e.toLowerCase() && same(password, p)) return { email: mail, role };
  }
  return null;
}

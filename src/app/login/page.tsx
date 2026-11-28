"use client";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Card } from "@/components/shell";

export default function Login() {
  const { t } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? "Error");
      // Full navigation so the new session is picked up everywhere.
      window.location.assign(json.role === "admin" ? "/admin" : "/cocina");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm py-8">
      <Card title={t.signIn}>
        <form onSubmit={submit} method="post" className="space-y-3">
          <label className="block text-sm">
            {t.email}
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" />
          </label>
          <label className="block text-sm">
            {t.password}
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white disabled:opacity-50">
            {t.signIn}
          </button>
        </form>
      </Card>
    </div>
  );
}

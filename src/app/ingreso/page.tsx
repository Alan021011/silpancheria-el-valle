"use client";
// Staff PIN screen, only used when STAFF_PIN is set.
import { useState } from "react";

export default function StaffLogin() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await fetch("/api/staff-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (!r.ok) return setError((await r.json()).error ?? "Error");
    const next = new URLSearchParams(window.location.search).get("next");
    // Only same-site paths are accepted as the return destination.
    window.location.assign(next?.startsWith("/") && !next.startsWith("//") ? next : "/");
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 p-8">
      <h1 className="text-2xl font-bold text-amber-950">Silpanchería El Valle</h1>
      <label className="block text-sm">
        PIN del personal / Staff PIN
        <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} className="mt-2 w-full rounded-xl border bg-white px-4 py-3" />
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button disabled={!pin} className="w-full rounded-xl bg-amber-900 py-3 font-semibold text-white disabled:opacity-40">
        Entrar / Sign in
      </button>
    </form>
  );
}

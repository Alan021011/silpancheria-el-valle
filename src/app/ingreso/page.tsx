"use client";
// Staff sign-in with one PIN per person, only used when PINs are configured.
import { useState } from "react";
import { demoWaiters } from "@/lib/domain/staff";
import { usePublicInfo } from "@/lib/use-public-info";

const HOME = { admin: "/admin", kitchen: "/cocina", waiter: "/mesero" } as const;

export default function StaffLogin() {
  const [identity, setIdentity] = useState(demoWaiters[0].id);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const info = usePublicInfo();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await fetch("/api/staff-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identity, pin }),
    });
    const json = await r.json();
    if (!r.ok) return setError(json.error ?? "Error");
    const next = new URLSearchParams(window.location.search).get("next");
    // Only same-site paths are accepted as the return destination.
    window.location.assign(next?.startsWith("/") && !next.startsWith("//") ? next : HOME[json.actor.role as keyof typeof HOME]);
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 p-8">
      <h1 className="text-2xl font-bold text-amber-950">{info?.restaurant}</h1>
      <label className="block text-sm">
        ¿Quién eres? / Who are you?
        <select value={identity} onChange={(e) => setIdentity(e.target.value)} className="mt-2 w-full rounded-xl border bg-white px-4 py-3">
          {(info?.waiters ?? demoWaiters).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
          <option value="kitchen">Cocina / Barra</option>
          <option value="admin">Administrador / Admin</option>
        </select>
      </label>
      <label className="block text-sm">
        PIN
        <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} className="mt-2 w-full rounded-xl border bg-white px-4 py-3" />
      </label>
      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <button disabled={!pin} className="w-full rounded-xl bg-amber-900 py-3 font-semibold text-white disabled:opacity-40">
        Iniciar turno / Start shift
      </button>
    </form>
  );
}

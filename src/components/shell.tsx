"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./app-context";

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang, online, user } = useApp();
  const path = usePathname();
  const links = [
    { href: "/mesero", label: t.waiter },
    { href: "/cocina", label: t.kitchen },
    { href: "/barra", label: t.bar },
    { href: "/admin", label: t.admin },
  ].filter((l) => l.href === "/mesero" || user?.role === "admin" || (user?.role === "cocinero" && l.href !== "/admin"));
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }
  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-10 border-b border-amber-900/10 bg-amber-50/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" className="font-bold text-amber-950">
            🍳 {t.appName}
          </Link>
          <nav className="flex flex-wrap gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-full px-3 py-1 text-sm ${path === l.href ? "bg-amber-900 text-white" : "text-amber-950 hover:bg-amber-100"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className={`flex items-center gap-1 ${online ? "text-emerald-700" : "text-red-700"}`}>
              <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-red-500"}`} />
              {online ? "online" : "offline"}
            </span>
            {user ? (
              <>
                <span className="hidden text-stone-600 sm:inline">{user.email}</span>
                <button onClick={signOut} className="rounded-full border border-amber-900/20 px-3 py-1 text-amber-950 hover:bg-amber-100">
                  {t.signOut}
                </button>
              </>
            ) : (
              <Link href="/login" className="rounded-full bg-amber-900 px-3 py-1 text-white">
                {t.signIn}
              </Link>
            )}
            <button
              onClick={() => setLang(lang === "es" ? "en" : "es")}
              className="rounded-full border border-amber-900/20 px-3 py-1 font-medium text-amber-950 hover:bg-amber-100"
              aria-label="Change language"
            >
              {lang === "es" ? "EN" : "ES"}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

export function Card({ title, children, className = "", right }: { title?: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border border-amber-900/10 bg-white p-4 shadow-sm ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="font-semibold text-amber-950">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export const bs = (n: number) => `${n.toFixed(2)} Bs`;
export const fmtQty = (n: number, unit: string) => `${Number.isInteger(n) ? n.toLocaleString("es-BO") : n.toFixed(1)} ${unit}`;

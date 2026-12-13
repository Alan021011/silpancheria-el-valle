"use client";
import Link from "next/link";
import { useApp } from "@/components/app-context";

export default function Home() {
  const { t, state } = useApp();
  const roles = [
    { href: "/mesero", icon: "🧾", title: t.waiter, desc: t.waiterDesc },
    { href: "/cocina", icon: "🍳", title: t.kitchen, desc: t.kitchenDesc },
    { href: "/barra", icon: "🥤", title: t.bar, desc: t.barDesc },
    { href: "/admin", icon: "📊", title: t.admin, desc: t.adminDesc },
  ];
  return (
    <div className="mx-auto max-w-3xl py-8">
      <h1 className="text-3xl font-bold text-amber-950">{state?.settings.restaurant}</h1>
      <p className="mt-2 text-stone-600">{t.tagline}</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {roles.map((r) => (
          <Link key={r.href} href={r.href} className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="text-3xl">{r.icon}</div>
            <div className="mt-3 text-lg font-semibold text-amber-950">{r.title}</div>
            <div className="text-sm text-stone-600">{r.desc}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}

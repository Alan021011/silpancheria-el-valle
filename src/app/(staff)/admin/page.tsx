"use client";
// The administrator, in tabs. The open tab lives in the URL hash, so a reload
// or the back button keeps the place.
import { useState, useSyncExternalStore } from "react";
import { useApp } from "@/components/app-context";
import { FloorPanel } from "@/components/floor-panel";
import { RecommendationPanel } from "@/components/recommendation-panel";
import { catalog } from "@/lib/domain/catalog";
import { stockAlerts } from "@/lib/domain/engine";
import { DayClose } from "./day-close";
import { Inventory } from "./inventory";
import { OpenOrders } from "./open-orders";
import { Overview } from "./overview";
import { SettingsForm } from "./settings-form";
import { adminText } from "./text";
import { Times } from "./times";

const TABS = ["resumen", "ia", "inventario", "caja", "tiempos", "cierre", "config"] as const;
type Tab = (typeof TABS)[number];

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

function useTab(): [Tab, (t: Tab) => void] {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  const tab = TABS.find((t) => t === hash) ?? "resumen";
  return [tab, (t) => (window.location.hash = t)];
}

export default function Admin() {
  const { t, lang, state } = useApp();
  const x = adminText[lang];
  const [tab, setTab] = useTab();
  const [msg, setMsg] = useState<string | null>(null);
  if (!state) return <p>…</p>;

  const run = async (fn: () => Promise<unknown>) => {
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const badges: Partial<Record<Tab, number>> = {
    inventario: stockAlerts(catalog, state.stock).length,
    ia: state.recommendations.filter((r) => r.status === "pending" && r.ai).length,
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-amber-950">📊 {t.admin}</h1>
      <nav className="flex gap-1 overflow-x-auto border-b border-amber-900/20 print:hidden" aria-label={x.tabsLabel}>
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            aria-current={tab === k ? "page" : undefined}
            className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-t-lg px-4 text-sm font-semibold ${tab === k ? "bg-amber-900 text-white" : "text-amber-950 hover:bg-amber-100"}`}
          >
            {x.tabs[k]}
            {!!badges[k] && <span className="num rounded-full bg-red-700 px-1.5 text-xs text-white">{badges[k]}</span>}
          </button>
        ))}
      </nav>
      {msg && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {t.error}: {msg}
        </p>
      )}

      {tab === "resumen" && <Overview run={run} onOpen={setTab} />}
      {tab === "ia" && <RecommendationPanel />}
      {tab === "inventario" && <Inventory />}
      {tab === "tiempos" && <Times />}
      {tab === "cierre" && <DayClose />}
      {tab === "config" && <SettingsForm />}
      {tab === "caja" && (
        <>
          <OpenOrders />
          <FloorPanel run={run} />
        </>
      )}
    </div>
  );
}

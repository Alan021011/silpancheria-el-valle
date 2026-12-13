"use client";
// The waiter's mobile app: header, three tabs at thumb reach and the pay screen.
import { BellRing, LogOut, ReceiptText, Table2, Volume2, VolumeX } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { useAlertSound, WAITER_TONE } from "@/components/use-alert-sound";
import { staffView, waiterActor } from "@/lib/auth/actor";
import { staffWaiters, waiterName } from "@/lib/domain/staff";
import { waiterDict } from "@/lib/i18n-waiter";
import type { BillTarget } from "@/lib/state/billing";
import { alertKeys } from "@/lib/state/waiter-alerts";
import { PayScreen } from "./pay-screen";
import { ServiceTab } from "./service-tab";
import { TakeOrderTab } from "./take-order-tab";
import { assignedTables, TablesTab } from "./tables-tab";
import { useIdentity } from "./use-identity";
import { Button, WaiterContext, type WaiterCtx } from "./ui";
import { VoidedNotices } from "./voided-notices";

type Tab = "service" | "tables" | "order";

export function WaiterApp() {
  const { state, online, lang, setLang } = useApp();
  const { identity, pick, signOut } = useIdentity();
  const w = waiterDict[lang];
  const [tab, setTab] = useState<Tab>("service");
  const [table, setTable] = useState<number | null>(null);
  const [orderMode, setOrderMode] = useState<string | null>(null);
  const [charging, setCharging] = useState<BillTarget | null>(null);
  const [error, setError] = useState<string | null>(null);

  const waiterId = identity.status === "ready" ? identity.waiterId : null;
  const view = useMemo(() => {
    const actor = waiterId ? waiterActor(waiterId) : null;
    return state && actor ? staffView(state, actor) : null;
  }, [state, waiterId]);

  const alerts = useMemo(() => (view ? alertKeys(view) : null), [view]);
  const sound = useAlertSound(alerts, "waiter-sound", WAITER_TONE);

  const run = useCallback<WaiterCtx["run"]>(async (fn) => {
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  const langButton = (
    <button type="button" onClick={() => setLang(lang === "es" ? "en" : "es")} className="min-h-11 min-w-11 text-sm font-bold text-wt-muted" aria-label="Change language">
      {lang === "es" ? "EN" : "ES"}
    </button>
  );

  if (identity.status === "pick") {
    return (
      <div className="mx-auto max-w-md space-y-3 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{w.who}</h1>
          {langButton}
        </div>
        {!identity.protected && <p className="rounded-xl bg-wt-peach-soft p-3 text-sm">{w.demoMode}</p>}
        {staffWaiters(state?.settings.waiter_names).map((p) => (
          <Button key={p.id} className="h-14 w-full text-base" onClick={() => pick(p.id)}>
            {p.name}
          </Button>
        ))}
      </div>
    );
  }
  if (!view || !waiterId || !alerts) return <p className="p-6">…</p>;

  const tables = assignedTables(view.assignments, waiterId);
  const inbox = alerts.length;

  const go = (next: Tab) => {
    setError(null);
    setCharging(null);
    setTab(next);
  };
  const charge = (target: BillTarget) => {
    setError(null);
    setCharging(target);
    window.scrollTo(0, 0);
  };
  const tabs = [
    { id: "service" as const, label: w.navService, icon: BellRing, badge: inbox },
    { id: "tables" as const, label: w.navTables, icon: Table2, badge: 0 },
    { id: "order" as const, label: w.navOrder, icon: ReceiptText, badge: 0 },
  ];

  return (
    <WaiterContext.Provider value={{ waiterId, view, w, run }}>
      <div className="mx-auto min-h-screen max-w-md pb-24">
        {!charging && (
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-wt-bg/95 px-4 py-3 shadow-sm backdrop-blur">
            <div>
              <div className="text-lg font-bold leading-tight">{waiterName(waiterId, view.settings.waiter_names)}</div>
              <div className="text-xs font-semibold text-wt-muted">
                {tables.length ? `${w.tables} ${tables.join(", ")}` : w.noTables}
                {!online && <span className="ml-2 text-wt-red">● offline</span>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {langButton}
              <button
                type="button"
                onClick={sound.toggle}
                aria-pressed={sound.on}
                className="flex h-11 w-11 items-center justify-center text-wt-muted"
                aria-label={sound.on ? w.soundOn : w.soundOff}
                title={sound.on ? w.soundOn : w.soundOff}
              >
                {sound.on ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
              <button type="button" onClick={signOut} className="flex h-11 w-11 items-center justify-center text-wt-muted" aria-label={w.exit} title={w.exit}>
                <LogOut size={20} />
              </button>
            </div>
          </header>
        )}

        <main className="p-4">
          {error && (
            <p className="mb-3 rounded-xl bg-wt-red-soft p-3 text-sm font-semibold text-wt-red-ink" role="alert">
              {error}
            </p>
          )}
          {!charging && <VoidedNotices />}
          {charging ? (
            <PayScreen key={charging.kind === "mesa" ? charging.session_id : charging.order_id} target={charging} onClose={() => setCharging(null)} />
          ) : tab === "service" ? (
            <ServiceTab onCharge={charge} />
          ) : tab === "tables" ? (
            <TablesTab
              selected={table}
              onSelect={setTable}
              onCharge={charge}
              onTakeOrder={(t) => {
                setOrderMode(`Mesa ${t}`);
                go("order");
              }}
            />
          ) : (
            <TakeOrderTab mode={orderMode} onMode={setOrderMode} onCharge={charge} />
          )}
        </main>

        {!charging && (
          <nav className="fixed inset-x-0 bottom-0 z-10 mx-auto grid h-[68px] max-w-md grid-cols-3 border-t border-wt-high bg-wt-bg">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => go(x.id)}
                aria-current={tab === x.id ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 text-xs font-bold ${tab === x.id ? "text-wt-primary" : "text-wt-muted"}`}
              >
                <x.icon size={22} />
                {x.label}
                {x.badge > 0 && (
                  <span className="absolute right-[26%] top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-wt-red px-1 text-[11px] text-white">
                    {x.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}
      </div>
    </WaiterContext.Provider>
  );
}

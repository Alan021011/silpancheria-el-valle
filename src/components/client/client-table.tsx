"use client";
// The client's digital menu: table and waiter on top, call button, menu and
// order tracking. No sign-up and no personal data.
import { useState } from "react";
import { clientDict } from "@/lib/i18n-client";
import { useLang } from "@/lib/use-lang";
import { usePublicInfo } from "@/lib/use-public-info";
import { cartToItems, flavorSummary, itemsToCart, SODA_ID } from "@/lib/domain/menu";
import { MAX_NOTES, PAY_METHODS, type PayMethod } from "@/lib/state/model";
import { Account, Receipt } from "./account";
import { MenuView, type MenuMode } from "./menu-view";
import { OrderCard } from "./order-timeline";
import { productMedia } from "./product-media";
import { useCart } from "./use-cart";
import { useVisit } from "./use-visit";

export function ClientTable({ table }: { table: number }) {
  const [lang, setLang] = useLang();
  const t = clientDict[lang];
  const visit = useVisit(table);
  const info = usePublicInfo();
  const [tab, setTab] = useState<"menu" | "orders">("menu");
  const { cart: savedCart, setCart, notes, setNotes, clearCart } = useCart(table);
  const [menuMode, setMenuMode] = useState<MenuMode>("carousel");
  const [dishIndex, setDishIndex] = useState(0);
  const [calling, setCalling] = useState<"no" | "reason" | "payment">("no");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const langButton = (
    <button
      onClick={() => setLang(lang === "es" ? "en" : "es")}
      className="min-h-11 min-w-11 rounded-full border border-white/40 px-3 text-sm font-medium"
      aria-label="Change language"
    >
      {lang === "es" ? "EN" : "ES"}
    </button>
  );

  if (visit.status !== "ready" || !visit.view) {
    return (
      <div className="mx-auto min-h-screen max-w-md">
        <header className="flex items-center justify-between bg-amber-900 px-4 py-4 text-white">
          <div>
            <div className="font-bold">{info?.restaurant}</div>
            <div className="text-sm text-amber-100">
              {t.table} {table}
            </div>
          </div>
          {langButton}
        </header>
        {visit.status === "loading" ? <p className="p-6">{t.loading}</p> : <CodeForm t={t} visit={visit} />}
        {!visit.online && <p className="px-6 text-sm text-red-700">{t.offline}</p>}
      </div>
    );
  }

  const view = visit.view;
  if (view.receipt) {
    return (
      <div className="mx-auto min-h-screen max-w-md">
        <header className="flex items-center justify-between bg-amber-900 px-4 py-4 text-white">
          <div className="font-bold">
            {t.table} {view.table}
          </div>
          {langButton}
        </header>
        <Receipt receipt={view.receipt} lang={lang} />
      </div>
    );
  }
  const waiting = view.orders.some((o) => o.status === "pending");
  // A diner always picks a soda brand, so a soda saved without one is dropped.
  const cart = Object.fromEntries(Object.entries(savedCart).filter(([key]) => key !== SODA_ID));
  // The cart never exceeds what is still available, even if stock drops meanwhile.
  const lines = cartToItems(cart, Object.fromEntries(view.menu.map((p) => [p.id, p.available])));
  const priceOf = (id: string) => view.menu.find((p) => p.id === id)!.price_bs;
  const cartTotal = lines.reduce((s, l) => s + l.qty * priceOf(l.product_id), 0);

  async function run(fn: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg === "Stock insuficiente" ? t.notEnough : msg);
    } finally {
      setBusy(false);
    }
  }

  const sendOrder = () =>
    run(async () => {
      await visit.send("/api/client/orders", "POST", { items: lines, notes });
      clearCart();
      setTab("orders");
    });

  const call = (reason: "ayuda" | "cuenta", payWith: PayMethod | null = null) =>
    run(async () => {
      await visit.send("/api/client/calls", "POST", { reason, pay_with: payWith });
      setCalling("no");
    });

  return (
    <div className={`mx-auto min-h-screen max-w-md bg-wt-bg ${lines.length ? "pb-32" : "pb-10"}`}>
      <header className="sticky top-0 z-10 bg-amber-900 text-white shadow">
        <div className="flex items-center justify-between px-4 pt-4">
          <div>
            <div className="text-xs text-amber-100">{view.restaurant}</div>
            <div className="text-lg font-bold">
              {t.table} {view.table}
            </div>
            <div className="text-sm text-amber-100">
              {t.servedBy}: {view.waiter}
            </div>
          </div>
          {langButton}
        </div>
        <div className="px-4 py-3">
          {view.call ? (
            <p className="rounded-lg bg-white/15 px-3 py-2 text-sm" role="status">
              🔔 {view.call.status === "on_way" ? t.callOnWay : t.callPending}
            </p>
          ) : calling === "no" ? (
            <button onClick={() => setCalling("reason")} className="w-full rounded-lg bg-white py-3 text-sm font-semibold text-amber-950">
              🔔 {t.callWaiter}
            </button>
          ) : (
            <div>
              {calling === "payment" && <p className="mb-2 text-sm">{t.payWith}</p>}
              <div className="flex gap-2">
                {calling === "reason" ? (
                  <>
                    <button disabled={busy} onClick={() => call("ayuda")} className="flex-1 rounded-lg bg-white py-3 text-sm font-semibold text-amber-950">
                      {t.help}
                    </button>
                    <button onClick={() => setCalling("payment")} className="flex-1 rounded-lg bg-white py-3 text-sm font-semibold text-amber-950">
                      {t.bill}
                    </button>
                  </>
                ) : (
                  PAY_METHODS.map((m) => (
                    <button key={m} disabled={busy} onClick={() => call("cuenta", m)} className="flex-1 rounded-lg bg-white py-3 text-sm font-semibold text-amber-950">
                      {t.methods[m]}
                    </button>
                  ))
                )}
                <button onClick={() => setCalling("no")} className="rounded-lg px-3 text-sm" aria-label={t.cancel}>
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>
        <nav className="grid grid-cols-2 bg-amber-950/40 text-sm font-semibold">
          {(["menu", "orders"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={`min-h-11 py-2 ${tab === k ? "border-b-4 border-white" : "text-amber-100"}`}>
              {k === "menu" ? t.menuTab : `${t.ordersTab} (${view.orders.length})`}
            </button>
          ))}
        </nav>
      </header>

      {!visit.online && <p className="bg-red-50 px-4 py-2 text-sm text-red-700">{t.offline}</p>}
      {error && (
        <p className="bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      {tab === "menu" ? (
        <div className="space-y-4 pb-4">
          <MenuView
            menu={view.menu} photos={view.photos}
            cart={cart}
            setCart={setCart}
            lang={lang}
            mode={menuMode}
            onMode={setMenuMode}
            index={dishIndex}
            onIndex={setDishIndex}
          />
          {lines.length > 0 && (
            <label className="block px-4">
              <span className="text-sm font-semibold text-amber-950">📝 {t.notes}</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value.slice(0, MAX_NOTES))}
                placeholder={t.notesHint}
                rows={2}
                className="mt-1 w-full rounded-xl border bg-white p-3 text-base"
              />
            </label>
          )}
          <p className="px-4 text-center text-sm text-stone-600">{t.tellWaiter}</p>
        </div>
      ) : (
        <div className="space-y-3 p-4">
          {view.orders.length === 0 && <p className="text-center text-stone-500">{t.noOrders}</p>}
          {[...view.orders].reverse().map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              lang={lang}
              onCancel={() => run(() => visit.send("/api/client/orders", "DELETE", { order_id: o.id }))}
              onResend={() => {
                setCart(itemsToCart(o.items));
                setNotes(o.notes);
                setTab("menu");
              }}
            />
          ))}
          {view.account.total_bs > 0 && (
            <section className="rounded-2xl bg-amber-100 p-4">
              <h2 className="mb-1 font-bold text-amber-950">🧾 {t.account}</h2>
              <Account lines={view.account.lines} total={view.account.total_bs} lang={lang} />
              <p className="mt-1 text-sm text-stone-600">{t.payNote}</p>
            </section>
          )}
        </div>
      )}

      {tab === "menu" && lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md border-t bg-white px-3 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
          {waiting && <p className="mb-1 text-xs text-amber-800">{t.waiting}</p>}
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="num font-bold">
                {lines.reduce((s, l) => s + l.qty, 0)} · {cartTotal.toFixed(2)} Bs
              </div>
              {/* What is about to be sent: the carousel shows one product at a time. */}
              <p className="line-clamp-2 text-xs text-stone-700" aria-label={t.yourOrder}>
                {lines
                  .map((l) => `${l.qty}× ${productMedia(l.product_id, "cocacola").names[lang].label}${l.product_id === SODA_ID ? ` (${flavorSummary(l, lang)})` : ""}`)
                  .join(" · ")}
              </p>
            </div>
            <button disabled={busy || waiting} onClick={sendOrder} className="min-h-12 whitespace-nowrap rounded-xl bg-emerald-700 px-4 font-semibold text-white disabled:opacity-40">
              {t.send}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CodeForm({ t, visit }: { t: (typeof clientDict)["es"]; visit: ReturnType<typeof useVisit> }) {
  const [code, setCode] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        visit.join(code);
      }}
      className="space-y-4 p-6"
    >
      {visit.ended && <p className="rounded-lg bg-amber-100 p-3 text-sm">{t.ended}</p>}
      <label className="block">
        <span className="text-lg font-bold text-amber-950">{t.enterTitle}</span>
        <span className="block text-sm text-stone-600">{t.enterHelp}</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          autoComplete="one-time-code"
          className="num mt-3 w-full rounded-xl border bg-white px-4 py-3 text-center text-3xl tracking-[0.5em]"
        />
      </label>
      {visit.joinError && (
        <p className="text-sm text-red-700" role="alert">
          {visit.joinError}
        </p>
      )}
      <button disabled={code.length !== 4} className="w-full rounded-xl bg-amber-900 py-3 font-semibold text-white disabled:opacity-40">
        {t.enter}
      </button>
    </form>
  );
}

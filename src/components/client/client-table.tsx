"use client";
// The client's digital menu: table and waiter on top, call button, menu and
// order tracking. No sign-up and no personal data.
import { useState } from "react";
import { clientDict } from "@/lib/i18n-client";
import { useLang } from "@/lib/use-lang";
import type { Category } from "@/lib/domain/types";
import { MAX_NOTES } from "@/lib/state/orders";
import { PAY_METHODS, type PayMethod } from "@/lib/state/model";
import { Account, Receipt } from "./account";
import { OrderCard, productLabel } from "./order-timeline";
import { useCart } from "./use-cart";
import { useVisit } from "./use-visit";

export function ClientTable({ table }: { table: number }) {
  const [lang, setLang] = useLang();
  const t = clientDict[lang];
  const visit = useVisit(table);
  const [tab, setTab] = useState<"menu" | "orders">("menu");
  const { cart, setCart, notes, setNotes, clearCart } = useCart(table);
  const [calling, setCalling] = useState<"no" | "reason" | "payment">("no");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const langButton = (
    <button
      onClick={() => setLang(lang === "es" ? "en" : "es")}
      className="rounded-full border border-white/40 px-3 py-1 text-sm font-medium"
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
            <div className="font-bold">Silpanchería El Valle</div>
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
  // The cart never exceeds what is still available, even if stock drops meanwhile.
  const lines = view.menu
    .map((p) => ({ product: p, qty: Math.min(cart[p.id] ?? 0, p.available) }))
    .filter((l) => l.qty > 0);
  const cartTotal = lines.reduce((s, l) => s + l.qty * l.product.price_bs, 0);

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
      await visit.send("/api/client/orders", "POST", { items: lines.map((l) => ({ product_id: l.product.id, qty: l.qty })), notes });
      clearCart();
      setTab("orders");
    });

  const call = (reason: "ayuda" | "cuenta", payWith: PayMethod | null = null) =>
    run(async () => {
      await visit.send("/api/client/calls", "POST", { reason, pay_with: payWith });
      setCalling("no");
    });

  const sections: { category: Category; title: string }[] = [
    { category: "Platos", title: `🍳 ${t.dishes}` },
    { category: "Bebidas", title: `🥤 ${t.drinks}` },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-md pb-40">
      <header className="sticky top-0 z-10 bg-amber-900 text-white shadow">
        <div className="flex items-center justify-between px-4 pt-4">
          <div>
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
            <button key={k} onClick={() => setTab(k)} className={`py-2 ${tab === k ? "border-b-4 border-white" : "text-amber-100"}`}>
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
        <div className="space-y-5 p-4">
          {sections.map((sec) => (
            <section key={sec.category}>
              <h2 className="mb-2 font-bold text-amber-950">{sec.title}</h2>
              <ul className="space-y-2">
                {view.menu
                  .filter((p) => p.category === sec.category)
                  .map((p) => {
                    const qty = Math.min(cart[p.id] ?? 0, p.available);
                    const soldOut = p.available === 0;
                    return (
                      <li key={p.id} className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm ${soldOut ? "opacity-50" : ""}`}>
                        <div>
                          <div className="font-medium">{productLabel(p.id, lang)}</div>
                          <div className="num text-sm text-stone-600">{p.price_bs.toFixed(2)} Bs</div>
                          {soldOut ? (
                            <span className="text-xs font-bold text-red-700">{t.soldOut}</span>
                          ) : (
                            p.available <= 5 && (
                              <span className="text-xs font-semibold text-amber-700">
                                {t.left} {p.available}
                              </span>
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setCart((c) => ({ ...c, [p.id]: Math.max(0, qty - 1) }))}
                            disabled={qty === 0}
                            className="h-11 w-11 rounded-full border text-xl disabled:opacity-30"
                            aria-label={`− ${productLabel(p.id, lang)}`}
                          >
                            −
                          </button>
                          <span className="num w-6 text-center font-bold">{qty}</span>
                          <button
                            onClick={() => setCart((c) => ({ ...c, [p.id]: qty + 1 }))}
                            disabled={qty >= p.available}
                            className="h-11 w-11 rounded-full bg-amber-900 text-xl text-white disabled:opacity-30"
                            aria-label={`+ ${productLabel(p.id, lang)}`}
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
          {lines.length > 0 && (
            <label className="block">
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
          <p className="text-center text-sm text-stone-500">{t.tellWaiter}</p>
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
                setCart(Object.fromEntries(o.items.map((i) => [i.product_id, i.qty])));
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
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-white p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
          <div className="mb-2 flex justify-between font-bold">
            <span>
              {t.yourOrder} ({lines.reduce((s, l) => s + l.qty, 0)})
            </span>
            <span className="num">{cartTotal.toFixed(2)} Bs</span>
          </div>
          {waiting && <p className="mb-2 text-sm text-amber-700">{t.waiting}</p>}
          <button disabled={busy || waiting} onClick={sendOrder} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-40">
            {t.send}
          </button>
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

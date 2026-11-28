"use client";
// What the client sees about one order, with one timeline per area because
// drinks usually leave the bar before dishes leave the kitchen.
import { clientDict } from "@/lib/i18n-client";
import { productNameEn } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";
import { catalog } from "@/lib/domain/catalog";
import { TIMELINE_STEPS, ticketStep, type ClientOrder, type TimelineStep } from "@/lib/state/client-view";

export function productLabel(id: string, lang: Lang) {
  return lang === "en" ? productNameEn[id] ?? id : catalog.products.find((p) => p.id === id)?.name ?? id;
}

function Steps({ current, lang }: { current: TimelineStep; lang: Lang }) {
  const t = clientDict[lang];
  const reached = TIMELINE_STEPS.indexOf(current);
  return (
    <ol className="mt-2">
      {TIMELINE_STEPS.map((step, i) => {
        const done = i <= reached;
        const now = i === reached && current !== "delivered";
        return (
          <li key={step} className="flex gap-3" aria-current={now ? "step" : undefined}>
            <div className="flex flex-col items-center">
              <span
                className={`mt-1 h-3 w-3 rounded-full ${done ? "bg-emerald-600" : "bg-stone-300"} ${now ? "ring-4 ring-emerald-200 motion-safe:animate-pulse" : ""}`}
              />
              {i < TIMELINE_STEPS.length - 1 && <span className={`w-0.5 flex-1 ${i < reached ? "bg-emerald-600" : "bg-stone-200"}`} />}
            </div>
            <span className={`pb-3 text-sm ${now ? "font-bold text-emerald-800" : done ? "text-stone-800" : "text-stone-400"}`}>
              {t.steps[step]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderCard({ order, lang, onCancel, onResend }: { order: ClientOrder; lang: Lang; onCancel: () => void; onResend: () => void }) {
  const t = clientDict[lang];
  const items = (list: ClientOrder["items"]) => (
    <ul className="text-sm text-stone-600">
      {list.map((i) => (
        <li key={i.product_id}>
          {i.qty}× {productLabel(i.product_id, lang)}
        </li>
      ))}
    </ul>
  );
  return (
    <article className="rounded-2xl border border-amber-900/10 bg-white p-4 shadow-sm">
      <div className="flex justify-between font-semibold text-amber-950">
        <span>#{order.id.replace("PED-", "")}</span>
        <span className="num">{order.total_bs.toFixed(2)} Bs</span>
      </div>
      {order.by_waiter && <p className="text-xs text-stone-500">{t.byWaiter}</p>}
      {order.edited_by_waiter && <p className="text-xs font-semibold text-amber-800">✏️ {t.edited}</p>}
      {order.notes && (
        <p className="text-sm text-stone-600">
          📝 {t.note}: {order.notes}
        </p>
      )}

      {order.status === "pending" && (
        <>
          {items(order.items)}
          <Steps current="sent" lang={lang} />
          {order.verifying && (
            <p className="mb-2 rounded-lg bg-amber-100 p-3 text-sm font-semibold text-amber-900" role="status">
              👀 {t.verifying}
            </p>
          )}
          <button onClick={onCancel} className="w-full rounded-lg border border-red-300 py-2 text-sm text-red-700">
            {t.cancelOrder}
          </button>
        </>
      )}
      {order.status === "rejected" && (
        <div className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <b>❌ {t.rejected}</b>
          <p>
            {t.reason}: {order.reject_reason && t.reasons[order.reject_reason]}
          </p>
          <button onClick={onResend} className="mt-2 w-full rounded-lg bg-red-700 py-2 font-semibold text-white">
            {t.resend}
          </button>
        </div>
      )}
      {order.status === "cancelled" && <p className="mt-2 text-sm text-stone-500">{t.cancelled}</p>}
      {order.status === "confirmed" &&
        order.tickets.map((tk) => (
          <section key={tk.area} className="mt-3 border-t pt-3">
            <h3 className="text-sm font-semibold">{tk.area === "Cocina" ? `🍳 ${t.dishes}` : `🥤 ${t.drinks}`}</h3>
            {items(tk.items)}
            <Steps current={ticketStep(tk)} lang={lang} />
          </section>
        ))}
    </article>
  );
}

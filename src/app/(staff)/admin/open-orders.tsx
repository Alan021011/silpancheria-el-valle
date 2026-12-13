"use client";
// Approved orders not yet paid. Only the owner can void one, and says whether
// the ingredients go back to the shelf or were already used.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card } from "@/components/shell";
import { itemLabel } from "@/lib/domain/menu";
import type { Order } from "@/lib/state/model";

const TEXT = {
  es: {
    title: "Pedidos sin cobrar",
    none: "No hay pedidos aprobados sin cobrar.",
    voidIt: "Anular",
    keep: "No anular",
    reason: "Motivo de la anulación",
    supplies: "¿Qué pasa con los insumos?",
    back: "No se preparó: vuelven al inventario",
    lost: "Ya se preparó: cuentan como merma",
    started: "Cocina o Barra ya empezó este pedido.",
    confirm: (id: string) => `Anular pedido #${id}`,
  },
  en: {
    title: "Unpaid orders",
    none: "No approved orders waiting for payment.",
    voidIt: "Void",
    keep: "Keep it",
    reason: "Reason for voiding",
    supplies: "What happens to the ingredients?",
    back: "Not prepared: they go back to inventory",
    lost: "Already prepared: they count as waste",
    started: "The kitchen or bar already started this order.",
    confirm: (id: string) => `Void order #${id}`,
  },
};

export function OpenOrders() {
  const { state, lang, t } = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  if (!state) return null;
  const x = TEXT[lang];
  const orders = state.orders.filter((o) => o.status === "confirmed" && !o.bill_id);

  return (
    <Card title={`🧾 ${x.title}`}>
      {orders.length === 0 && <p className="text-sm text-stone-600">{x.none}</p>}
      <ul>
        {orders.map((o) => (
          <li key={o.id} className="border-t py-2 first:border-0">
            <div className="flex items-center gap-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  <span className="num">#{o.id.replace("PED-", "")}</span> · {o.mode === "Para llevar" ? t.takeaway : o.mode.replace("Mesa", t.table)}
                </div>
                <div className="text-stone-700">{o.items.map((i) => `${i.qty}× ${itemLabel(i, lang)}`).join(" · ")}</div>
                <div className="text-stone-500">{o.tickets.map((tk) => `${tk.area === "Cocina" ? t.kitchen : t.bar}: ${t.status[tk.status]}`).join(" · ")}</div>
              </div>
              <b className="num whitespace-nowrap">{bs(o.total_bs)}</b>
              <button
                type="button"
                aria-expanded={openId === o.id}
                onClick={() => setOpenId(openId === o.id ? null : o.id)}
                className="min-h-11 rounded-lg border border-red-300 px-3 text-red-700"
              >
                {openId === o.id ? x.keep : x.voidIt}
              </button>
            </div>
            {openId === o.id && <VoidForm order={o} onDone={() => setOpenId(null)} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** A top-level component, so the data refresh does not take the cursor away while typing. */
function VoidForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const { lang, t, call } = useApp();
  const x = TEXT[lang];
  const started = order.tickets.some((tk) => tk.status !== "Pendiente");
  const [reason, setReason] = useState("");
  const [returnStock, setReturnStock] = useState(!started);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call(`/api/orders/${order.id}`, "PATCH", { action: "cancel", reason, return_stock: returnStock });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-3 rounded-xl bg-red-50 p-3 text-sm">
      <label className="block">
        <span className="block text-stone-700">{x.reason}</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={140} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-2" />
      </label>
      <fieldset>
        <legend className="text-stone-700">{x.supplies}</legend>
        {[true, false].map((value) => (
          <label key={String(value)} className="flex min-h-11 items-center gap-2">
            <input type="radio" name={`stock-${order.id}`} checked={returnStock === value} onChange={() => setReturnStock(value)} />
            {value ? x.back : x.lost}
          </label>
        ))}
        {started && <p className="font-semibold text-red-800">{x.started}</p>}
      </fieldset>
      <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-red-700 px-4 font-semibold text-white disabled:opacity-50">
        {x.confirm(order.id.replace("PED-", ""))}
      </button>
      {error && (
        <p className="text-red-700" role="alert">
          {t.error}: {error}
        </p>
      )}
    </form>
  );
}

"use client";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card } from "@/components/shell";
import { catalog } from "@/lib/domain/catalog";
import { TAKEAWAY } from "@/lib/domain/types";

export default function Waiter() {
  const { t, state, call, productName } = useApp();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [takeaway, setTakeaway] = useState(false);
  const [table, setTable] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const price = (id: string) => state?.menuPrices[id] ?? catalog.products.find((p) => p.id === id)!.price_bs;
  const items = Object.entries(cart).filter(([, q]) => q > 0).map(([product_id, qty]) => ({ product_id, qty }));
  const total = items.reduce((s, i) => s + price(i.product_id) * i.qty, 0);
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const order = (await call("/api/orders", "POST", { items, mode: takeaway ? TAKEAWAY : `Mesa ${table}` })) as { id: string };
      setMsg({ ok: true, text: `${t.sent}: ${order.id}` });
      setCart({});
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card title={t.menu}>
        <div className="grid gap-3 sm:grid-cols-2">
          {catalog.products.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
              <div>
                <div className="font-medium">{productName(p.id)}</div>
                <div className="text-sm text-stone-500">
                  {bs(price(p.id))} · {p.area === "Cocina" ? t.kitchen : t.bar}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => add(p.id, -1)} className="h-9 w-9 rounded-full border text-lg" aria-label="-">−</button>
                <span className="num w-6 text-center font-semibold">{cart[p.id] ?? 0}</span>
                <button onClick={() => add(p.id, 1)} className="h-9 w-9 rounded-full bg-amber-900 text-lg text-white" aria-label="+">+</button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={t.order}>
        <div className="mb-4 flex gap-2">
          <button onClick={() => setTakeaway(false)} className={`flex-1 rounded-lg px-3 py-2 text-sm ${!takeaway ? "bg-amber-900 text-white" : "border"}`}>
            {t.table}
          </button>
          <button onClick={() => setTakeaway(true)} className={`flex-1 rounded-lg px-3 py-2 text-sm ${takeaway ? "bg-amber-900 text-white" : "border"}`}>
            {t.takeaway}
          </button>
        </div>
        {!takeaway && (
          <label className="mb-4 flex items-center gap-2 text-sm">
            {t.table}
            <input type="number" min={1} value={table} onChange={(e) => setTable(Math.max(1, Number(e.target.value)))} className="w-20 rounded-lg border px-2 py-1" />
          </label>
        )}
        {items.length === 0 ? (
          <p className="text-sm text-stone-500">{t.empty}</p>
        ) : (
          <ul className="divide-y text-sm">
            {items.map((i) => (
              <li key={i.product_id} className="flex justify-between py-2">
                <span>{i.qty} × {productName(i.product_id)}</span>
                <span className="num">{bs(price(i.product_id) * i.qty)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex items-center justify-between border-t pt-3 text-lg font-bold">
          <span>{t.total}</span>
          <span className="num">{bs(total)}</span>
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={() => setCart({})} className="rounded-lg border px-3 py-2 text-sm">{t.clear}</button>
          <button disabled={!items.length || busy} onClick={send} className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 font-semibold text-white disabled:opacity-40">
            {t.send}
          </button>
        </div>
        {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
      </Card>
    </div>
  );
}

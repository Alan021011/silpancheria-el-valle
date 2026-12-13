"use client";
// The owner types in what arrived from the supplier and what was thrown away.
// Kept as its own component so the data refresh does not take the cursor away.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card } from "@/components/shell";
import { catalog } from "@/lib/domain/catalog";
import { factor, perUnit } from "./overview";
import { adminText } from "./text";

/** Quantities are typed in kg, L or units; the engine works in g, ml or unid. */
const bigUnit = (unit: string) => (unit === "unid" ? "unid" : unit === "ml" ? "L" : "kg");
/** A decimal comma is how prices are written in Bolivia. */
const num = (text: string) => Number(text.trim().replace(",", "."));

export function StockForm() {
  const { t, lang, state, call, supplyName } = useApp();
  const x = adminText[lang];
  const [kind, setKind] = useState<"compra" | "merma">("compra");
  const [supplyId, setSupplyId] = useState("INS-01");
  const [qty, setQty] = useState("");
  const [total, setTotal] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!state) return null;

  const supply = catalog.supplies.find((s) => s.id === supplyId)!;
  const amount = num(qty) * factor(supply.unit);
  const current = state.prices[supplyId] * factor(supply.unit);
  const unitPrice = kind === "compra" && total.trim() && num(qty) > 0 ? num(total) / num(qty) : null;
  const change = unitPrice === null ? 0 : ((unitPrice - current) / current) * 100;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await call("/api/stock", "POST", {
        kind,
        supply_id: supplyId,
        qty: amount,
        ...(kind === "merma" ? { reason } : total.trim() ? { total_bs: num(total) } : {}),
      });
      setQty("");
      setTotal("");
      setReason("");
      setMsg({ ok: true, text: x.saved });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field = "num mt-1 min-h-11 w-full rounded-lg border px-2";
  return (
    <Card title={x.moveTitle}>
      <div className="mb-3 flex gap-2" role="group" aria-label={x.moveTitle}>
        {(["compra", "merma"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setMsg(null);
            }}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${kind === k ? "bg-amber-900 text-white" : "border border-amber-900/20 text-amber-950"}`}
          >
            {x.kinds[k]}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">
          <span className="block text-stone-600">{t.supply}</span>
          <select value={supplyId} onChange={(e) => setSupplyId(e.target.value)} className={field}>
            {catalog.supplies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} · {supplyName(s.id)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-stone-600">
            {x.quantity} ({bigUnit(supply.unit)})
          </span>
          <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" required className={field} />
        </label>
        {kind === "compra" ? (
          <label className="text-sm">
            <span className="block text-stone-600">{x.totalPaid}</span>
            <input value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" className={field} />
          </label>
        ) : (
          <label className="text-sm">
            <span className="block text-stone-600">{x.reason}</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={140} className={field} />
          </label>
        )}
        <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
          {x.register[kind]}
        </button>
      </form>
      {kind === "compra" && (
        <p className={`num mt-2 text-sm ${Math.abs(change) >= 0.05 ? "font-semibold text-red-700" : "text-stone-600"}`}>
          {unitPrice === null || !Number.isFinite(unitPrice)
            ? x.keepsPrice(`${current.toFixed(2)} ${perUnit(supply.unit)}`)
            : x.newPrice(`${unitPrice.toFixed(2)} ${perUnit(supply.unit)}`, `${change > 0 ? "+" : ""}${change.toFixed(1)}%`)}
        </p>
      )}
      {kind === "merma" && num(qty) > 0 && <p className="num mt-2 text-sm text-stone-600">{x.lostValue(bs(amount * state.prices[supplyId]))}</p>}
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-800" : "text-red-700"}`} role={msg.ok ? "status" : "alert"}>
          {msg.ok ? msg.text : `${t.error}: ${msg.text}`}
        </p>
      )}
    </Card>
  );
}

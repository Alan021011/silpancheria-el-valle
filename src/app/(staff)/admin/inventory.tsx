"use client";
// Stock against minimums, and the money hidden in daily waste.
import { useApp } from "@/components/app-context";
import { bs, Card, fmtQty } from "@/components/shell";
import { catalog, supplyUnits, wasteData } from "@/lib/domain/catalog";
import { localDay, wasteLog, wasteReport } from "@/lib/domain/insights";
import { StockForm } from "./stock-form";
import { adminText } from "./text";

const unitOf = (id: string) => catalog.supplies.find((s) => s.id === id)!.unit;

export function Inventory() {
  const { t, lang, state, supplyName } = useApp();
  const x = adminText[lang];
  if (!state) return null;

  const used: Record<string, number> = {};
  for (const o of state.orders.filter((o) => o.status === "confirmed"))
    for (const [id, q] of Object.entries(o.consumed)) used[id] = (used[id] ?? 0) + q;
  const waste = wasteReport(wasteLog(wasteData, state.stockLog, supplyUnits), state.prices);
  const moves = state.stockLog.slice(-10).reverse();
  // Below minimum first, so the problem is visible without scrolling.
  const supplies = [...catalog.supplies].sort(
    (a, b) => Number(state.stock[a.id] >= a.min_stock) - Number(state.stock[b.id] >= b.min_stock),
  );

  return (
    <div className="space-y-4">
      <StockForm />

      <Card title={t.stock}>
        <div className="overflow-x-auto">
          <table className="num w-full text-sm">
            <thead className="text-left text-stone-600">
              <tr>
                <th className="py-1">{t.supply}</th>
                <th>{t.current}</th>
                <th>{t.minimum}</th>
                <th>{t.used}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {supplies.map((s) => {
                const low = state.stock[s.id] < s.min_stock;
                return (
                  <tr key={s.id} className={`border-t ${low ? "bg-red-50" : ""}`}>
                    <td className="py-1.5">
                      {s.id} · {supplyName(s.id)}
                    </td>
                    <td className={low ? "font-bold text-red-700" : ""}>{fmtQty(state.stock[s.id], s.unit)}</td>
                    <td>{fmtQty(s.min_stock, s.unit)}</td>
                    <td>{used[s.id] ? fmtQty(used[s.id], s.unit) : "—"}</td>
                    <td>
                      {low ? (
                        <span className="rounded-full bg-red-700 px-2 py-0.5 text-xs text-white">{t.low}</span>
                      ) : (
                        <span className="text-xs text-emerald-800">{t.ok}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={x.movesTitle}>
        {moves.length === 0 ? (
          <p className="text-sm text-stone-600">{x.movesEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="num w-full text-sm">
              <thead className="text-left text-stone-600">
                <tr>
                  <th className="py-1">{x.date}</th>
                  <th>{x.type}</th>
                  <th>{t.supply}</th>
                  <th>{x.quantity}</th>
                  <th>{x.value}</th>
                  <th>{x.reason}</th>
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="py-1.5">{localDay(m.at)}</td>
                    <td>{x.kinds[m.kind]}</td>
                    <td>{supplyName(m.supply_id)}</td>
                    <td>
                      {m.kind === "compra" ? "+" : "−"}
                      {fmtQty(m.qty, unitOf(m.supply_id))}
                    </td>
                    <td>{bs(m.value_bs)}</td>
                    <td className="text-stone-700">{m.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`🗑️ ${x.wasteTitle}`}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-sm text-stone-600">{x.total}</div>
            <div className="num text-2xl font-bold">{bs(waste.total_bs)}</div>
            <div className="text-sm text-stone-600">{x.wasteDays(waste.days)}</div>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-sm text-stone-600">{x.perDay}</div>
            <div className="num text-2xl font-bold">{bs(waste.per_day_bs)}</div>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-sm text-stone-600">{x.topLoss}</div>
            <ul className="num text-sm">
              {waste.by_supply.slice(0, 3).map((s) => (
                <li key={s.supply_id} className="flex justify-between gap-2">
                  <span>{supplyName(s.supply_id)}</span>
                  <b>{bs(s.value_bs)}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="num w-full text-sm">
            <thead className="text-left text-stone-600">
              <tr>
                <th className="py-1">{x.date}</th>
                <th>{t.supply}</th>
                <th>{x.lost}</th>
                <th>{x.value}</th>
                <th>{x.reason}</th>
              </tr>
            </thead>
            <tbody>
              {waste.rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="py-1.5">{r.date}</td>
                  <td>{supplyName(r.supply_id)}</td>
                  <td>{fmtQty(r.qty_lost, unitOf(r.supply_id))}</td>
                  <td>{bs(r.value_bs)}</td>
                  {/* Reasons are written in Spanish. */}
                  <td className="text-stone-700" lang="es">
                    {r.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-600">{x.wasteNote}</p>
      </Card>
    </div>
  );
}

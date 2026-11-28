"use client";
import { useState, useSyncExternalStore } from "react";
import { useApp } from "@/components/app-context";
import { FloorPanel } from "@/components/floor-panel";
import { RecommendationPanel } from "@/components/recommendation-panel";
import { bs, Card, fmtQty } from "@/components/shell";
import { catalog, officialTestCase, priceHistoryData } from "@/lib/domain/catalog";
import { marginPct, productCost, stockAlerts } from "@/lib/domain/engine";

/** Calendar day in Bolivia time (YYYY-MM-DD). */
const day = (iso: string | number) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/La_Paz" });
const subscribeDay = (cb: () => void) => {
  const id = setInterval(cb, 60_000);
  return () => clearInterval(id);
};

/** g and ml are priced per kg / L in the UI; the engine works per g / ml. */
const factor = (unit: string) => (unit === "unid" ? 1 : 1000);

export default function Admin() {
  const { t, state, call, productName, supplyName } = useApp();
  const [supplyId, setSupplyId] = useState("INS-01");
  const [newPrice, setNewPrice] = useState("56");
  const [msg, setMsg] = useState<string | null>(null);
  const todayKey = useSyncExternalStore(subscribeDay, () => day(Date.now()), () => "");
  if (!state) return <p>…</p>;

  const alerts = stockAlerts(catalog, state.stock);
  const confirmed = state.orders.filter((o) => o.status === "confirmed");
  const today = confirmed.filter((o) => day(o.created_at) === todayKey);
  const sales = today.reduce((s, o) => s + o.total_bs, 0);
  const rows = new Map<string, { product: string; takeaway: boolean; units: number; sales: number; cost: number }>();
  for (const o of today)
    for (const it of o.items) {
      const takeaway = o.mode === "Para llevar";
      const key = `${it.product_id}|${takeaway}`;
      const r = rows.get(key) ?? { product: it.product_id, takeaway, units: 0, sales: 0, cost: 0 };
      r.units += it.qty;
      r.sales += it.qty * (o.unit_prices[it.product_id] ?? 0);
      r.cost += it.qty * (o.unit_costs[it.product_id] ?? 0);
      rows.set(key, r);
    }
  const breakdown = [...rows.values()].sort((a, b) => a.product.localeCompare(b.product) || Number(a.takeaway) - Number(b.takeaway));
  const cost = breakdown.reduce((s, r) => s + r.cost, 0);
  const byMode = (takeaway: boolean) => breakdown.filter((r) => r.takeaway === takeaway).reduce((s, r) => s + r.sales, 0);
  // Cost "before" = same recipes with each supply's price prior to its last change.
  const previousPrices = { ...state.prices };
  for (const p of state.priceLog) previousPrices[p.supply_id] = p.from_bs;
  const used: Record<string, number> = {};
  for (const o of confirmed) for (const [id, q] of Object.entries(o.consumed)) used[id] = (used[id] ?? 0) + q;

  const run = async (fn: () => Promise<unknown>) => {
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const supply = catalog.supplies.find((s) => s.id === supplyId)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold text-amber-950">📊 {t.admin}</h1>
        <button
          onClick={() => run(async () => {
            for (const o of officialTestCase.orders) await call("/api/orders", "POST", { items: o.items, mode: o.mode });
          })}
          className="rounded-lg border border-amber-900/20 bg-white px-3 py-2 text-sm"
        >
          {t.caseOrders}
        </button>
        <button onClick={() => run(() => call("/api/reset", "POST"))} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm text-red-700">
          {t.reset}
        </button>
      </div>
      {msg && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t.error}: {msg}</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><div className="text-sm text-stone-500">{t.sales}</div><div className="num text-3xl font-bold">{bs(sales)}</div></Card>
        <Card><div className="text-sm text-stone-500">{t.orders}</div><div className="num text-3xl font-bold">{today.length}</div></Card>
        <Card className={alerts.length ? "border-red-300 bg-red-50" : ""}>
          <div className="text-sm text-stone-500">{t.alerts}</div>
          <div className="num text-3xl font-bold">{alerts.length}</div>
          <div className="text-sm text-red-700">{alerts.map((a) => `${supplyName(a.supply_id)} (${fmtQty(a.stock, catalog.supplies.find((s) => s.id === a.supply_id)!.unit)})`).join(" · ")}</div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t.supplierPrice}>
          <div className="flex flex-wrap items-end gap-2">
            <select value={supplyId} onChange={(e) => setSupplyId(e.target.value)} className="rounded-lg border px-2 py-2 text-sm">
              {catalog.supplies.map((s) => (
                <option key={s.id} value={s.id}>{s.id} · {supplyName(s.id)}</option>
              ))}
            </select>
            <label className="text-sm">
              <span className="block text-stone-500">{t.perKg}</span>
              <input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} inputMode="decimal" className="w-28 rounded-lg border px-2 py-2" />
            </label>
            <button
              onClick={() => run(() => call("/api/prices", "POST", { supply_id: supplyId, unit_price_bs: Number(newPrice) / factor(supply.unit) }))}
              className="rounded-lg bg-amber-900 px-3 py-2 text-sm text-white"
            >
              {t.update}
            </button>
            <button
              onClick={() => run(() => call("/api/prices", "POST", { supply_id: officialTestCase.price_update.supply_id, unit_price_bs: officialTestCase.price_update.to_unit_price_bs }))}
              className="rounded-lg border px-3 py-2 text-sm"
            >
              {t.casePrice}
            </button>
          </div>
          <p className="mt-3 text-sm text-stone-500">
            {t.current}: {(state.prices[supplyId] * factor(supply.unit)).toFixed(2)} {supply.unit === "unid" ? "Bs/unid" : supply.unit === "ml" ? "Bs/L" : "Bs/kg"}
          </p>
          <h3 className="mt-3 text-sm font-semibold">{t.history}: {supplyName(supplyId)}</h3>
          <ul className="num mt-1 text-sm">
            {[
              // The 27/11 rise (PH-04) is left out: the admin records it live.
              ...priceHistoryData.filter((h) => h.supply_id === supplyId && h.id !== "PH-04").map((h) => ({ at: h.date, price: h.unit_price_bs })),
              ...state.priceLog.filter((p) => p.supply_id === supplyId).map((p) => ({ at: day(p.at), price: p.to_bs })),
            ].map((h, i) => (
              <li key={i} className="flex justify-between border-t py-1">
                <span>{h.at.slice(0, 10)}</span>
                <span>{(h.price * factor(supply.unit)).toFixed(2)} Bs</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={t.costs} className="overflow-x-auto">
          <table className="num w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr><th className="py-1">{t.product}</th><th>{t.price}</th><th>{t.prevCost}</th><th>{t.cost}</th><th>{t.prevMargin}</th><th>{t.margin}</th></tr>
            </thead>
            <tbody>
              {catalog.products.map((p) => {
                const cost = productCost(catalog, p.id, state.prices);
                const price = state.menuPrices[p.id];
                const m = marginPct(price, cost);
                const before = productCost(catalog, p.id, previousPrices);
                const mBefore = marginPct(price, before);
                const delta = m - mBefore;
                return (
                  <tr key={p.id} className="border-t">
                    <td className="py-1.5">{productName(p.id)}</td>
                    <td>{bs(price)}</td>
                    <td>{bs(before)}</td>
                    <td className={cost > before + 0.005 ? "font-semibold text-red-700" : ""}>{bs(cost)}</td>
                    <td>{mBefore.toFixed(1)}%</td>
                    <td>
                      {m.toFixed(1)}%
                      {Math.abs(delta) >= 0.05 && <span className={`ml-1 text-xs ${delta < 0 ? "text-red-700" : "text-emerald-700"}`}>({delta > 0 ? "+" : ""}{delta.toFixed(1)} pp)</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title={t.salesDetail} className="overflow-x-auto">
        <p className="mb-2 text-sm text-stone-600">
          {t.table}: <b>{bs(byMode(false))}</b> · {t.takeaway}: <b>{bs(byMode(true))}</b> · {t.supplyCost}: <b>{bs(cost)}</b> · {t.profit}:{" "}
          <b>{bs(sales - cost)}</b>
        </p>
        {breakdown.length === 0 ? (
          <p className="text-sm text-stone-500">{t.noSales}</p>
        ) : (
          <table className="num w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr><th className="py-1">{t.product}</th><th>{t.orderType}</th><th>{t.units}</th><th>{t.salesCol}</th><th>{t.supplyCost}</th><th>{t.profit}</th></tr>
            </thead>
            <tbody>
              {breakdown.map((r) => (
                <tr key={`${r.product}-${r.takeaway}`} className="border-t">
                  <td className="py-1.5">{productName(r.product)}</td>
                  <td>{r.takeaway ? t.takeaway : t.table}</td>
                  <td>{r.units}</td>
                  <td>{bs(r.sales)}</td>
                  <td>{bs(r.cost)}</td>
                  <td>{bs(r.sales - r.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-stone-500">{t.profitNote}</p>
      </Card>

      <Card title={t.stock}>
        <table className="num w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr><th className="py-1">{t.supply}</th><th>{t.current}</th><th>{t.minimum}</th><th>{t.used}</th><th></th></tr>
          </thead>
          <tbody>
            {catalog.supplies.map((s) => {
              const low = state.stock[s.id] < s.min_stock;
              return (
                <tr key={s.id} className={`border-t ${low ? "bg-red-50" : ""}`}>
                  <td className="py-1.5">{s.id} · {supplyName(s.id)}</td>
                  <td className={low ? "font-bold text-red-700" : ""}>{fmtQty(state.stock[s.id], s.unit)}</td>
                  <td>{fmtQty(s.min_stock, s.unit)}</td>
                  <td>{used[s.id] ? fmtQty(used[s.id], s.unit) : "—"}</td>
                  <td>{low ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{t.low}</span> : <span className="text-xs text-emerald-700">{t.ok}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <FloorPanel run={run} />

      <RecommendationPanel />
    </div>
  );
}

"use client";
// First screen of the owner: today's numbers, what a price change did to each
// dish, and the way into the AI recommendation.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card, fmtQty } from "@/components/shell";
import { catalog, initialPrices, officialTestCase, supplyUnits, wasteData } from "@/lib/domain/catalog";
import { marginPct, productCost, stockAlerts } from "@/lib/domain/engine";
import { localDay, priceImpact, wasteLog, wasteReport } from "@/lib/domain/insights";
import { adminText } from "./text";

/** g and ml are priced per kg / L in the UI; the engine works per g / ml. */
export const factor = (unit: string) => (unit === "unid" ? 1 : 1000);
export const perUnit = (unit: string) => (unit === "unid" ? "Bs/unid" : unit === "ml" ? "Bs/L" : "Bs/kg");
const supplyOf = (id: string) => catalog.supplies.find((s) => s.id === id)!;

interface Props {
  run: (fn: () => Promise<unknown>) => void;
  onOpen: (tab: "ia" | "inventario") => void;
}

export function Overview({ run, onOpen }: Props) {
  const { t, lang, state, productName, supplyName } = useApp();
  const x = adminText[lang];
  if (!state) return null;

  const alerts = stockAlerts(catalog, state.stock);
  const confirmed = state.orders.filter((o) => o.status === "confirmed");
  const today = localDay(new Date().toISOString());
  const todays = confirmed.filter((o) => localDay(o.created_at) === today);
  const sales = todays.reduce((s, o) => s + o.total_bs, 0);
  const soldItems = confirmed.flatMap((o) => o.items);
  const waste = wasteReport(wasteLog(wasteData, state.stockLog, supplyUnits), state.prices);
  const impact = priceImpact(catalog, initialPrices(), state.prices, state.menuPrices, soldItems);
  const rec = state.recommendations[0];

  return (
    <div className="space-y-4">
      <DemoControls run={run} hasOrders={state.orders.length > 0} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-stone-600">{t.sales}</div>
          <div className="num text-3xl font-bold">{bs(sales)}</div>
        </Card>
        <Card>
          <div className="text-sm text-stone-600">{t.orders}</div>
          <div className="num text-3xl font-bold">{todays.length}</div>
        </Card>
        <button type="button" onClick={() => onOpen("inventario")} className="text-left">
          <Card className={`h-full ${alerts.length ? "border-red-300 bg-red-50" : ""}`}>
            <div className="text-sm text-stone-600">{t.alerts}</div>
            <div className="num text-3xl font-bold">{alerts.length}</div>
            <div className="text-sm text-red-700">
              {alerts.map((a) => `${supplyName(a.supply_id)} (${fmtQty(a.stock, supplyOf(a.supply_id).unit)})`).join(" · ")}
            </div>
          </Card>
        </button>
        <button type="button" onClick={() => onOpen("inventario")} className="text-left">
          <Card className="h-full">
            <div className="text-sm text-stone-600">{x.waste}</div>
            <div className="num text-3xl font-bold">{bs(waste.total_bs)}</div>
            <div className="text-sm text-stone-600">{x.wasteDays(waste.days)}</div>
          </Card>
        </button>
      </div>

      {impact.supplies.length > 0 && (
        <section className="rounded-2xl border-2 border-red-300 bg-red-50 p-4" aria-live="polite">
          <h2 className="font-bold text-red-900">⚠️ {impact.supplies.some((s) => s.change_pct > 0) ? x.priceAlert : x.priceDown}</h2>
          <ul className="num mt-1 text-sm text-red-900">
            {impact.supplies.map((s) => {
              const u = supplyOf(s.supply_id).unit;
              return (
                <li key={s.supply_id}>
                  <b>{supplyName(s.supply_id)}</b>: {(s.from_bs * factor(u)).toFixed(2)} → {(s.to_bs * factor(u)).toFixed(2)} {perUnit(u)} ({s.change_pct > 0 ? "+" : ""}
                  {s.change_pct.toFixed(2)}% {x.vsStart})
                </li>
              );
            })}
          </ul>
          {impact.products.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-xl bg-white">
              <table className="num w-full text-sm">
                <thead className="text-left text-stone-600">
                  <tr>
                    {[x.dish, x.marginChange, x.unitsSold, x.extraCost, x.recover].map((h) => (
                      <th key={h} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {impact.products.map((p) => (
                    <tr key={p.product_id} className="border-t">
                      <td className="px-3 py-1.5">{productName(p.product_id)}</td>
                      <td className="px-3">
                        {p.margin_before_pct.toFixed(1)}% → <b className="text-red-700">{p.margin_now_pct.toFixed(1)}%</b>
                      </td>
                      <td className="px-3">{p.units_sold}</td>
                      <td className="px-3">{bs(p.extra_cost_sold_bs)}</td>
                      <td className="px-3">{bs(p.price_to_recover_bs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-sm font-semibold text-red-900">{x.extraTotal(bs(impact.extra_cost_sold_bs))}</p>
          <p className="text-xs text-stone-700">{x.recoverNote}</p>
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
        <div>
          <h2 className="font-semibold text-emerald-950">🤖 {x.aiCallout}</h2>
          <p className="text-sm text-emerald-950">{!rec ? x.aiNone : rec.status === "pending" && rec.ai ? x.aiPending : x.aiReviewed}</p>
        </div>
        <button type="button" onClick={() => onOpen("ia")} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white">
          {x.goAi} →
        </button>
      </section>

      <div className="grid gap-4 xl:grid-cols-[22rem_1fr]">
        <SupplierPrice run={run} />
        <Card title={t.costs}>
          <div className="overflow-x-auto">
            <table className="num w-full text-sm">
              <thead className="text-left text-stone-600">
                <tr>
                  <th className="py-1">{t.product}</th>
                  <th>{t.price}</th>
                  <th>{t.baseCost}</th>
                  <th>{t.cost}</th>
                  <th>{t.margin}</th>
                  <th>{x.unitsSold}</th>
                </tr>
              </thead>
              <tbody>
                {catalog.products.map((p) => {
                  const cost = productCost(catalog, p.id, state.prices);
                  const price = state.menuPrices[p.id];
                  const margin = marginPct(price, cost);
                  const delta = margin - marginPct(p.price_bs, p.base_cost_bs);
                  return (
                    <tr key={p.id} className="border-t">
                      <td className="py-1.5">{productName(p.id)}</td>
                      <td>{bs(price)}</td>
                      <td>{bs(p.base_cost_bs)}</td>
                      <td className={cost > p.base_cost_bs + 0.005 ? "font-semibold text-red-700" : ""}>{bs(cost)}</td>
                      <td>
                        {margin.toFixed(1)}%
                        {Math.abs(delta) >= 0.05 && (
                          <span className={`ml-1 text-xs ${delta < 0 ? "text-red-700" : "text-emerald-700"}`}>
                            ({delta > 0 ? "+" : ""}
                            {delta.toFixed(1)} pp)
                          </span>
                        )}
                      </td>
                      <td>{soldItems.filter((i) => i.product_id === p.id).reduce((s, i) => s + i.qty, 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

/** A top-level component, so the data refresh does not take the cursor away while typing. */
function SupplierPrice({ run }: { run: Props["run"] }) {
  const { t, state, call, supplyName } = useApp();
  const [supplyId, setSupplyId] = useState("INS-01");
  const [price, setPrice] = useState("56");
  if (!state) return null;
  const supply = supplyOf(supplyId);
  const save = (supply_id: string, unit_price_bs: number) => run(() => call("/api/prices", "POST", { supply_id, unit_price_bs }));
  return (
    <Card title={t.supplierPrice}>
      <label className="block text-sm">
        <span className="block text-stone-600">{t.supply}</span>
        <select value={supplyId} onChange={(e) => setSupplyId(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-2">
          {catalog.supplies.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} · {supplyName(s.id)}
            </option>
          ))}
        </select>
      </label>
      <p className="num mt-2 text-sm text-stone-600">
        {t.current}: {(state.prices[supplyId] * factor(supply.unit)).toFixed(2)} {perUnit(supply.unit)}
      </p>
      <div className="mt-2 flex items-end gap-2">
        <label className="flex-1 text-sm">
          <span className="block text-stone-600">{perUnit(supply.unit)}</span>
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="num mt-1 min-h-11 w-full rounded-lg border px-2" />
        </label>
        <button type="button" onClick={() => save(supplyId, Number(price) / factor(supply.unit))} className="min-h-11 rounded-lg bg-amber-900 px-3 text-sm text-white">
          {t.update}
        </button>
      </div>
      <button
        type="button"
        onClick={() => save(officialTestCase.price_update.supply_id, officialTestCase.price_update.to_unit_price_bs)}
        className="mt-2 min-h-11 w-full rounded-lg border px-3 text-sm"
      >
        {t.casePrice}
      </button>
    </Card>
  );
}

function DemoControls({ run, hasOrders }: { run: Props["run"]; hasOrders: boolean }) {
  const { t, lang, call } = useApp();
  const x = adminText[lang];
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-auto text-sm text-stone-600">{x.demo}</span>
      <button
        type="button"
        disabled={hasOrders}
        title={hasOrders ? x.loadedHint : undefined}
        onClick={() =>
          run(async () => {
            for (const o of officialTestCase.orders) await call("/api/orders", "POST", { items: o.items, mode: o.mode });
          })
        }
        className="min-h-11 rounded-lg border border-amber-900/20 bg-white px-3 text-sm disabled:opacity-40"
      >
        {t.caseOrders}
      </button>
      {confirming ? (
        <span className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-1" role="alertdialog" aria-label={x.confirmReset}>
          <span className="text-sm text-red-800">{x.confirmReset}</span>
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              run(() => call("/api/reset", "POST"));
            }}
            className="min-h-11 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white"
          >
            {x.yesReset}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-lg border bg-white px-3 text-sm">
            {x.cancel}
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 rounded-lg border border-red-300 bg-white px-3 text-sm text-red-700">
          {t.reset}
        </button>
      )}
    </div>
  );
}

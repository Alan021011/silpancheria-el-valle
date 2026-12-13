"use client";
// How long the kitchen, the bar and each waiter take: right now and by date.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Elapsed } from "@/components/elapsed";
import { Card } from "@/components/shell";
import { localDay } from "@/lib/domain/insights";
import { waiterName } from "@/lib/domain/staff";
import { METRICS, timeReport, WAITER_METRICS, type Metric, type Stat } from "@/lib/domain/time-report";
import { clock, ticketWait } from "@/lib/state/times";

const TEXT = {
  es: {
    now: "Esperando ahora",
    nothingNow: "Nadie está esperando.",
    date: "Fecha",
    metric: {
      cocina: "Cocina prepara",
      barra: "Barra prepara",
      aprobar: "Mesero aprueba el pedido",
      llamada: "Mesero responde al llamado",
      recoger: "Mesero recoge el plato",
      llevar: "Mesero lo lleva a la mesa",
      mesa: "Del pedido a la mesa",
    } as Record<Metric, string>,
    avg: "promedio",
    summary: (s: Stat) => `${s.count} ${s.count === 1 ? "vez" : "veces"} · máximo ${clock(s.max)}`,
    late: (n: number) => `${n} ${n === 1 ? "atrasado" : "atrasados"}`,
    empty: "Sin datos en esta fecha.",
    waiters: "Por mesero (promedio)",
    waiter: "Mesero",
    dishes: "Preparación por producto",
    dish: "Producto",
    max: "Máximo",
    average: "Promedio",
    how: "Los tiempos se miden entre los botones que se presionan: si alguien marca tarde, el tiempo sale más largo. Los límites se cambian en Configuración.",
    table: "Mesa",
    takeaway: "Para llevar",
    onKitchen: "en cocina",
    onBar: "en barra",
    onWaiter: "espera al mesero",
    toApprove: "pedido por aprobar",
    call: "llamó al mesero",
  },
  en: {
    now: "Waiting now",
    nothingNow: "Nobody is waiting.",
    date: "Date",
    metric: {
      cocina: "Kitchen prepares",
      barra: "Bar prepares",
      aprobar: "Waiter approves the order",
      llamada: "Waiter answers a call",
      recoger: "Waiter picks the plate up",
      llevar: "Waiter takes it to the table",
      mesa: "From order to table",
    } as Record<Metric, string>,
    avg: "average",
    summary: (s: Stat) => `${s.count} ${s.count === 1 ? "time" : "times"} · longest ${clock(s.max)}`,
    late: (n: number) => `${n} late`,
    empty: "No data on this date.",
    waiters: "By waiter (average)",
    waiter: "Waiter",
    dishes: "Preparation by product",
    dish: "Product",
    max: "Longest",
    average: "Average",
    how: "Times are measured between button presses: a late press makes a longer time. Limits are changed under Settings.",
    table: "Table",
    takeaway: "Takeaway",
    onKitchen: "in the kitchen",
    onBar: "at the bar",
    onWaiter: "waiting for the waiter",
    toApprove: "order to approve",
    call: "called the waiter",
  },
};

export function Times() {
  const { state, lang, productName } = useApp();
  const [day, setDay] = useState(() => localDay(new Date().toISOString()));
  if (!state) return null;
  const x = TEXT[lang];
  const { limits, waiter_names } = state.settings;
  const r = timeReport(state, day);
  const place = (mode: string) => (mode === "Para llevar" ? x.takeaway : mode.replace("Mesa", x.table));
  const ref = (id: string) => `#${id.replace("PED-", "")}`;
  const on = { cocina: x.onKitchen, barra: x.onBar, mesero: x.onWaiter };

  // Longest wait first.
  const waiting = [
    ...state.orders.flatMap((o) =>
      o.tickets.flatMap((t) => {
        const w = ticketWait(o, t);
        return w?.since ? [{ key: `${o.id}-${t.area}`, text: `${place(o.mode)} · ${ref(o.id)} ${on[w.on]}`, since: w.since, limit: limits[w.on] }] : [];
      }),
    ),
    ...state.orders.filter((o) => o.status === "pending").map((o) => ({ key: o.id, text: `${place(o.mode)} · ${ref(o.id)} ${x.toApprove}`, since: o.created_at, limit: limits.mesero })),
    ...state.calls.filter((c) => c.status === "pending").map((c) => ({ key: c.id, text: `${x.table} ${c.table} · ${x.call}`, since: c.created_at, limit: limits.mesero })),
  ].sort((a, b) => a.since.localeCompare(b.since));

  return (
    <div className="space-y-4">
      <Card title={`⏳ ${x.now}`}>
        {waiting.length === 0 && <p className="text-sm text-stone-600">{x.nothingNow}</p>}
        <ul className="text-sm">
          {waiting.map((w) => (
            <li key={w.key} className="flex flex-wrap items-center justify-between gap-2 border-t py-1.5 first:border-0">
              <span>{w.text}</span>
              <Elapsed since={w.since} limitMin={w.limit} />
            </li>
          ))}
        </ul>
      </Card>

      <label className="block text-sm">
        <span className="block text-stone-600">{x.date}</span>
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="mt-1 min-h-11 rounded-lg border bg-white px-2" />
      </label>

      <dl className="num grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {METRICS.map((m) => {
          const s = r.totals[m];
          return (
            <div key={m} className="rounded-2xl border border-amber-900/10 bg-white p-4">
              <dt className="text-sm text-stone-600">{x.metric[m]}</dt>
              <dd className="text-2xl font-bold">{s ? clock(s.avg) : "—"}</dd>
              <dd className="text-xs text-stone-600">{s ? `${x.avg} · ${x.summary(s)}` : x.empty}</dd>
              {!!s?.late && <dd className="mt-1 text-xs font-bold text-red-700">⚠ {x.late(s.late)}</dd>}
            </div>
          );
        })}
      </dl>

      {r.waiters.length > 0 && (
        <Card title={x.waiters}>
          <div className="overflow-x-auto">
            <table className="num w-full text-sm">
              <thead>
                <tr className="text-left text-stone-600">
                  <th className="py-1 font-medium">{x.waiter}</th>
                  {WAITER_METRICS.map((m) => (
                    <th key={m} className="px-2 py-1 font-medium">
                      {x.metric[m].replace(/^(Mesero|Waiter) /, "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.waiters.map((w) => (
                  <tr key={w.id} className="border-t">
                    <td className="py-2 font-semibold">{waiterName(w.id, waiter_names)}</td>
                    {WAITER_METRICS.map((m) => (
                      <td key={m} className="px-2">
                        {w[m] ? clock(w[m].avg) : "—"}
                        {!!w[m]?.late && <span className="ml-1 text-xs font-bold text-red-700">⚠ {w[m].late}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {r.dishes.length > 0 && (
        <Card title={x.dishes}>
          <table className="num w-full text-sm">
            <thead>
              <tr className="text-left text-stone-600">
                <th className="py-1 font-medium">{x.dish}</th>
                <th className="px-2 py-1 font-medium">{x.average}</th>
                <th className="py-1 font-medium">{x.max}</th>
              </tr>
            </thead>
            <tbody>
              {r.dishes.map((d) => (
                <tr key={d.id} className="border-t">
                  <td className="py-2">{productName(d.id)}</td>
                  <td className="px-2">{clock(d.stat.avg)}</td>
                  <td>{clock(d.stat.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-stone-600">{x.how}</p>
    </div>
  );
}

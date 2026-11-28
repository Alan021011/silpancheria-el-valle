"use client";
// Admin: who serves each table, the fixed link for each NFC card, money collected
// and the latest actions.
import { useApp } from "./app-context";
import { bs, Card } from "./shell";
import { demoWaiters, TABLE_NUMBERS, waiterName } from "@/lib/domain/staff";
import { cents, PAY_METHODS } from "@/lib/state/model";

const TEXT = {
  es: {
    floor: "Mesas y meseros",
    table: "Mesa",
    card: "Enlace para la tarjeta NFC / QR impreso",
    none: "Sin mesero",
    cash: "Cierre de caja",
    sold: "Vendido (aprobado)",
    collected: "Cobrado",
    pending: "Por cobrar",
    efectivo: "Efectivo",
    qr: "QR",
    tarjeta: "Tarjeta",
    byWaiter: "Cobrado por mesero",
    log: "Registro de acciones",
    nothing: "Sin movimientos",
    synthetic: "Meseros y mesas son datos de prueba ficticios.",
  },
  en: {
    floor: "Tables and waiters",
    table: "Table",
    card: "Link for the NFC card / printed QR",
    none: "No waiter",
    cash: "Cash summary",
    sold: "Sold (approved)",
    collected: "Collected",
    pending: "Still to collect",
    efectivo: "Cash",
    qr: "QR",
    tarjeta: "Card",
    byWaiter: "Collected by waiter",
    log: "Action log",
    nothing: "No activity",
    synthetic: "Waiters and tables are fictitious demo data.",
  },
};

export function FloorPanel({ run }: { run: (fn: () => Promise<unknown>) => void }) {
  const { state, lang, call } = useApp();
  if (!state) return null;
  const x = TEXT[lang];
  const sum = (list: number[]) => list.reduce((t, n) => t + cents(n), 0) / 100;
  const payments = state.bills.flatMap((b) => b.payments);
  const sold = sum(state.orders.filter((o) => o.status === "confirmed").map((o) => o.total_bs));
  const collected = sum(state.bills.map((b) => b.total_bs));
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card title={`🪑 ${x.floor}`}>
        <table className="w-full text-sm">
          <tbody>
            {TABLE_NUMBERS.map((table) => (
              <tr key={table} className="border-t first:border-0">
                <td className="py-2 font-semibold">
                  {x.table} {table}
                </td>
                <td>
                  <select
                    value={state.assignments[table] ?? ""}
                    onChange={(e) => run(() => call("/api/assignments", "POST", { table, waiter_id: e.target.value || null }))}
                    className="rounded-lg border bg-white px-2 py-1.5"
                    aria-label={`${x.table} ${table}`}
                  >
                    <option value="">{x.none}</option>
                    {demoWaiters.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="break-all text-xs text-stone-500">
                  <a href={`/m/${table}`} target="_blank" rel="noreferrer" className="underline" title={x.card}>
                    {origin}/m/{table}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-stone-500">
          {x.card}. {x.synthetic}
        </p>
      </Card>

      <Card title={`💵 ${x.cash}`}>
        <dl className="num grid grid-cols-3 gap-2 text-sm">
          {[
            [x.sold, sold],
            [x.collected, collected],
            [x.pending, sum([sold, -collected])],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-stone-50 p-3">
              <dt className="text-stone-500">{label}</dt>
              <dd className="text-xl font-bold">{bs(Number(value))}</dd>
            </div>
          ))}
        </dl>
        <ul className="num mt-3 text-sm">
          {PAY_METHODS.map((m) => (
            <li key={m} className="flex justify-between border-t py-1.5">
              <span>{x[m]}</span>
              <b>{bs(sum(payments.filter((p) => p.method === m).map((p) => p.amount_bs)))}</b>
            </li>
          ))}
        </ul>
        <h3 className="mt-3 text-sm font-semibold">{x.byWaiter}</h3>
        <ul className="num text-sm">
          {demoWaiters.map((w) => (
            <li key={w.id} className="flex justify-between py-0.5">
              <span>{w.name}</span>
              <span>{bs(sum(state.bills.filter((b) => b.waiter_id === w.id).map((b) => b.total_bs)))}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={`📜 ${x.log}`} className="xl:col-span-2">
        {state.audit.length === 0 && <p className="text-sm text-stone-500">{x.nothing}</p>}
        <ul className="max-h-56 overflow-y-auto text-xs text-stone-600">
          {[...state.audit].reverse().slice(0, 30).map((a, i) => (
            <li key={`${a.at}-${i}`} className="border-t py-1 first:border-0">
              {new Date(a.at).toLocaleTimeString("es-BO")} · <b>{a.actor === "admin" || a.actor === "kitchen" ? a.actor : waiterName(a.actor)}</b> · {a.action} · {a.target}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

"use client";
// Admin: who serves each table, the fixed link for each NFC card and the latest
// actions. Money is in the day close tab.
import { useApp } from "./app-context";
import { Card } from "./shell";
import { staffWaiters, tableNumbers, waiterName } from "@/lib/domain/staff";

const TEXT = {
  es: {
    floor: "Mesas y meseros",
    table: "Mesa",
    card: "Enlace para la tarjeta NFC / QR impreso",
    none: "Sin mesero",
    log: "Registro de acciones",
    nothing: "Sin movimientos",
    edit: "Los nombres y el número de mesas se cambian en Configuración.",
  },
  en: {
    floor: "Tables and waiters",
    table: "Table",
    card: "Link for the NFC card / printed QR",
    none: "No waiter",
    log: "Action log",
    nothing: "No activity",
    edit: "Change names and the number of tables under Settings.",
  },
};

export function FloorPanel({ run }: { run: (fn: () => Promise<unknown>) => void }) {
  const { state, lang, call } = useApp();
  if (!state) return null;
  const x = TEXT[lang];
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card title={`🪑 ${x.floor}`}>
        <table className="w-full text-sm">
          <tbody>
            {tableNumbers(state.settings.tables).map((table) => (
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
                    {staffWaiters(state.settings.waiter_names).map((w) => (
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
          {x.card}. {x.edit}
        </p>
      </Card>

      <Card title={`📜 ${x.log}`} className="xl:col-span-2">
        {state.audit.length === 0 && <p className="text-sm text-stone-500">{x.nothing}</p>}
        <ul className="max-h-56 overflow-y-auto text-xs text-stone-600">
          {[...state.audit].reverse().slice(0, 30).map((a, i) => (
            <li key={`${a.at}-${i}`} className="border-t py-1 first:border-0">
              {new Date(a.at).toLocaleTimeString("es-BO")} · <b>{a.actor === "admin" || a.actor === "kitchen" ? a.actor : waiterName(a.actor, state.settings.waiter_names)}</b> · {a.action} · {a.target}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

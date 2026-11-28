"use client";
import { useApp } from "./app-context";
import { itemLabel } from "@/lib/domain/menu";
import type { Area, TicketStatus } from "@/lib/domain/types";

const COLUMNS: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];
const COLORS: Record<TicketStatus, string> = {
  Pendiente: "border-amber-300 bg-amber-50",
  "En preparación": "border-sky-300 bg-sky-50",
  Listo: "border-emerald-300 bg-emerald-50",
};

/** Kitchen or bar board: only the items routed to this area. */
export function TicketsBoard({ area }: { area: Area }) {
  const { t, state, call, lang } = useApp();
  const tickets = (state?.orders ?? []).flatMap((o) =>
    o.tickets.filter((tk) => tk.area === area && tk.delivery !== "entregado").map((tk) => ({ ...tk, order: o })),
  );

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-amber-950">
        {area === "Cocina" ? `🍳 ${t.kitchen}` : `🥤 ${t.bar}`}
      </h1>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = tickets.filter((tk) => tk.status === col);
          return (
            <div key={col} className="rounded-2xl bg-white/60 p-3">
              <h2 className="mb-3 font-semibold text-stone-700">
                {t.status[col]} <span className="text-stone-400">({list.length})</span>
              </h2>
              <div className="space-y-3">
                {list.length === 0 && <p className="text-sm text-stone-400">{t.noTickets}</p>}
                {list.map((tk) => (
                  <div key={tk.order.id} className={`rounded-xl border-2 p-3 ${COLORS[col]}`}>
                    <div className="flex justify-between text-sm font-semibold">
                      <span>#{tk.order.id.replace("PED-", "")}</span>
                      <span>{tk.order.mode === "Para llevar" ? `🥡 ${t.takeaway}` : tk.order.mode.replace("Mesa", t.table)}</span>
                    </div>
                    <ul className="my-2 text-sm">
                      {tk.items.map((i) => (
                        <li key={i.product_id}>
                          <b>{i.qty}×</b> {itemLabel(i, lang)}
                        </li>
                      ))}
                    </ul>
                    {tk.order.notes && <p className="mb-2 rounded-lg bg-white px-2 py-1.5 text-sm font-semibold">📝 {tk.order.notes}</p>}
                    {col !== "Listo" && (
                      <button
                        onClick={() => call(`/api/orders/${tk.order.id}`, "PATCH", { action: "advance", area }).catch(() => undefined)}
                        className="w-full rounded-lg bg-amber-900 px-3 py-1.5 text-sm font-medium text-white"
                      >
                        {t.next[col]}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

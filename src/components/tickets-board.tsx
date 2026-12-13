"use client";
import { useApp } from "./app-context";
import { Elapsed } from "./elapsed";
import { BOARD_TONE, useAlertSound } from "./use-alert-sound";
import { itemLabel } from "@/lib/domain/menu";
import type { Area, TicketStatus } from "@/lib/domain/types";
import { ticketWait } from "@/lib/state/times";
import { boardKeys } from "@/lib/state/waiter-alerts";

const COLUMNS: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];
const COLORS: Record<TicketStatus, string> = {
  Pendiente: "border-amber-300 bg-amber-50",
  "En preparación": "border-sky-300 bg-sky-50",
  Listo: "border-emerald-300 bg-emerald-50",
};

/** Kitchen or bar board: only the items routed to this area. */
export function TicketsBoard({ area }: { area: Area }) {
  const { t, state, call, lang } = useApp();
  const sound = useAlertSound(state ? boardKeys(state.orders, area) : null, "board-sound", BOARD_TONE);
  const all = (state?.orders ?? []).flatMap((o) => o.tickets.filter((tk) => tk.area === area).map((tk) => ({ ...tk, order: o })));
  const tickets = all.filter((tk) => tk.order.status === "confirmed" && tk.delivery !== "entregado");
  // Voided by the owner: stays on screen until someone here says they saw it.
  const voided = all.filter((tk) => tk.order.cancelled_at && !tk.cancel_seen && tk.delivery !== "entregado");

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-amber-950">
          {area === "Cocina" ? `🍳 ${t.kitchen}` : `🥤 ${t.bar}`}
        </h1>
        {state && (
          <button
            type="button"
            onClick={sound.toggle}
            aria-pressed={sound.on}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${sound.blocked ? "bg-red-700 text-white" : "border border-amber-900/20 bg-white text-amber-950"}`}
          >
            {sound.blocked ? `🔔 ${t.tapForSound}` : sound.on ? `🔊 ${t.soundOn}` : `🔇 ${t.soundOff}`}
          </button>
        )}
      </div>
      {voided.length > 0 && (
        <div className="mb-4 space-y-2" role="alert">
          {voided.map((tk) => (
            <div key={tk.order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-red-400 bg-red-50 p-3">
              <div className="text-sm text-red-900">
                <b>
                  ⛔ {t.voided} #{tk.order.id.replace("PED-", "")} ·{" "}
                  {tk.order.mode === "Para llevar" ? t.takeaway : tk.order.mode.replace("Mesa", t.table)}
                </b>
                <div>{tk.items.map((i) => `${i.qty}× ${itemLabel(i, lang)}`).join(" · ")}</div>
                <div className="text-stone-700">{tk.order.cancel_reason}</div>
              </div>
              <button
                onClick={() => call(`/api/orders/${tk.order.id}`, "PATCH", { action: "cancel_seen", area }).catch(() => undefined)}
                className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white"
              >
                {t.seen}
              </button>
            </div>
          ))}
        </div>
      )}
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
                    {state && (
                      <div className="mt-1">
                        {(() => {
                          const wait = ticketWait(tk.order, tk);
                          if (!wait) return null;
                          const label = col !== "Listo" ? undefined : tk.delivery === "en_camino" ? t.onTheWay : t.waitingWaiter;
                          return <Elapsed since={wait.since} limitMin={state.settings.limits[wait.on]} label={label} />;
                        })()}
                      </div>
                    )}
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

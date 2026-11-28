"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./app-context";
import type { Area, TicketStatus } from "@/lib/domain/types";

const COLUMNS: TicketStatus[] = ["Pendiente", "En preparación", "Listo"];
const COLORS: Record<TicketStatus, string> = {
  Pendiente: "border-amber-300 bg-amber-50",
  "En preparación": "border-sky-300 bg-sky-50",
  Listo: "border-emerald-300 bg-emerald-50",
};
const LATE_MINUTES = 10;
/** Finished tickets leave the active work; only the latest few stay visible. */
const READY_VISIBLE = 5;

function beep(ctx: AudioContext) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.25, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.6);
}

/** Kitchen or bar board: only the items routed to this area, first in, first out. */
export function TicketsBoard({ area }: { area: Area }) {
  const { t, state, call, productName } = useApp();
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const seen = useRef<{ area: Area; ids: Set<string> } | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const tickets = (state?.orders ?? [])
    .flatMap((o) => o.tickets.filter((tk) => tk.area === area && tk.delivery !== "entregado").map((tk) => ({ ...tk, order: o })))
    .sort((a, b) => a.sent_at.localeCompare(b.sent_at));

  const pendingKey = tickets.filter((tk) => tk.status === "Pendiente").map((tk) => `${tk.order.id}@${tk.sent_at}`).join("|");
  const loaded = Boolean(state);
  useEffect(() => {
    if (!loaded) return;
    const ids = new Set(pendingKey ? pendingKey.split("|") : []);
    const previous = seen.current;
    if (previous && previous.area === area && audio.current && [...ids].some((id) => !previous.ids.has(id))) beep(audio.current);
    seen.current = { area, ids };
  }, [pendingKey, loaded, area]);

  function toggleSound() {
    if (sound) {
      void audio.current?.close();
      audio.current = null;
    } else {
      audio.current = new AudioContext(); // browsers require a click before playing sound
      beep(audio.current);
    }
    setSound(!sound);
  }

  const pending: Record<string, number> = {};
  for (const tk of tickets) if (tk.status === "Pendiente") for (const i of tk.items) pending[i.product_id] = (pending[i.product_id] ?? 0) + i.qty;

  async function advance(id: string, from: TicketStatus) {
    setBusy(id);
    setError(null);
    try {
      await call(`/api/orders/${id}`, "PATCH", { action: "advance", area, from });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold text-amber-950">{area === "Cocina" ? `🍳 ${t.kitchen}` : `🥤 ${t.bar}`}</h1>
        {(["Cocina", "Barra"] as Area[]).map((a) => (
          <Link
            key={a}
            href={a === "Cocina" ? "/cocina" : "/barra"}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${a === area ? "bg-amber-900 text-white" : "border border-amber-900/20 bg-white"}`}
          >
            {a === "Cocina" ? t.kitchen : t.bar}
          </Link>
        ))}
        <button onClick={toggleSound} aria-pressed={sound} className="rounded-lg border border-amber-900/20 bg-white px-3 py-2 text-sm">
          {sound ? `🔔 ${t.soundOn}` : `🔕 ${t.soundOff}`}
        </button>
      </div>

      <p className="mb-4 rounded-xl bg-amber-100 p-3 text-amber-950">
        <b>{t.toPrepare}:</b>{" "}
        {Object.keys(pending).length ? Object.entries(pending).map(([id, q]) => `${q} × ${productName(id)}`).join(" · ") : t.nothing}
      </p>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const all = tickets.filter((tk) => tk.status === col);
          const list = col === "Listo" ? [...all].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, READY_VISIBLE) : all;
          return (
            <div key={col} className="rounded-2xl bg-white/60 p-3">
              <h2 className="mb-3 font-semibold text-stone-700">
                {t.status[col]} <span className="text-stone-400">({all.length})</span>
              </h2>
              <div className="space-y-3">
                {list.length === 0 && <p className="text-sm text-stone-400">{t.noTickets}</p>}
                {list.map((tk) => {
                  const end = col === "Listo" ? Date.parse(tk.updated_at) : now;
                  const seconds = end === null ? 0 : Math.max(0, Math.floor((end - Date.parse(tk.sent_at)) / 1000));
                  const late = col !== "Listo" && seconds >= LATE_MINUTES * 60;
                  const time = new Date(tk.sent_at).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
                  return (
                    <div key={tk.order.id} className={`rounded-xl border-2 p-3 ${late ? "border-red-500 bg-red-50" : COLORS[col]}`}>
                      <div className="flex justify-between font-semibold">
                        <span>#{tk.order.id.replace("PED-", "")}</span>
                        <span>{tk.order.mode === "Para llevar" ? `🥡 ${t.takeaway}` : tk.order.mode.replace("Mesa", t.table)}</span>
                      </div>
                      <div className={`num text-xs ${late ? "font-bold text-red-700" : "text-stone-500"}`}>
                        {now === null ? "" : `${time} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min`}
                      </div>
                      <ul className="my-2">
                        {tk.items.map((i) => (
                          <li key={i.product_id}>
                            <b>{i.qty}×</b> {productName(i.product_id)}
                          </li>
                        ))}
                      </ul>
                      {tk.order.notes && <p className="mb-2 rounded-lg bg-white px-2 py-1.5 text-sm font-semibold">📝 {tk.order.notes}</p>}
                      {col !== "Listo" && (
                        <button
                          disabled={busy === tk.order.id}
                          onClick={() => advance(tk.order.id, col)}
                          className="w-full rounded-lg bg-amber-900 px-3 py-3 text-base font-semibold text-white disabled:opacity-50"
                        >
                          {t.next[col]}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

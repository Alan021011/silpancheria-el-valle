"use client";
// Opens and closes table visits and shows the QR or code to hand to the client.
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card } from "@/components/shell";
import { demoWaiters, TABLE_NUMBERS } from "@/lib/domain/staff";
import type { TableSession } from "@/lib/state/state";

type Run = (fn: () => Promise<unknown>) => void;

/** Set NEXT_PUBLIC_BASE_URL when phones reach the app through another address. */
const baseUrl = () => process.env.NEXT_PUBLIC_BASE_URL || window.location.origin;

export function TablesPanel({ run }: { run: Run }) {
  const { t, state, call } = useApp();
  const [waiter, setWaiter] = useState(demoWaiters[0]);
  if (!state) return null;

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        {t.waiterName}
        <select value={waiter} onChange={(e) => setWaiter(e.target.value)} className="rounded-lg border bg-white px-2 py-2">
          {demoWaiters.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TABLE_NUMBERS.map((table) => {
          const visit = state.sessions.find((s) => s.table === table && s.status === "open");
          return (
            <Card key={table} title={`${t.table} ${table}`} className={visit ? "border-emerald-400" : ""}>
              {visit ? (
                <OpenVisit visit={visit} run={run} />
              ) : (
                <>
                  <p className="mb-3 text-sm text-stone-400">{t.free}</p>
                  <button onClick={() => run(() => call("/api/tables", "POST", { table, waiter }))} className="w-full rounded-lg bg-amber-900 py-2 text-sm font-semibold text-white">
                    {t.openTable}
                  </button>
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function OpenVisit({ visit, run }: { visit: TableSession; run: Run }) {
  const { t, state, call } = useApp();
  const [showQr, setShowQr] = useState(false);
  const total = (state?.orders ?? [])
    .filter((o) => o.session_id === visit.id && o.status === "confirmed")
    .reduce((s, o) => s + o.total_bs, 0);
  const patch = (action: "close" | "renew") => run(() => call(`/api/tables/${visit.id}`, "PATCH", { action }));

  return (
    <div className="space-y-2 text-sm">
      <p>{visit.waiter}</p>
      <p>
        {t.code}: <b className="num text-2xl tracking-widest">{visit.code}</b>
      </p>
      <p className="num">
        {t.consumed}: <b>{bs(total)}</b>
      </p>
      <button onClick={() => setShowQr((v) => !v)} className="w-full rounded-lg bg-emerald-700 py-2 font-semibold text-white">
        {showQr ? t.hideQr : t.showQr}
      </button>
      {showQr && <Qr table={visit.table} code={visit.code} />}
      <div className="flex gap-2">
        <button onClick={() => patch("renew")} className="flex-1 rounded-lg border py-2">
          {t.newCode}
        </button>
        <button onClick={() => patch("close")} className="flex-1 rounded-lg border border-red-300 py-2 text-red-700">
          {t.closeTable}
        </button>
      </div>
    </div>
  );
}

function Qr({ table, code }: { table: number; code: string }) {
  const { t } = useApp();
  const [src, setSrc] = useState<string | null>(null);
  const card = `${baseUrl()}/m/${table}`;
  const direct = `${card}?c=${code}`;

  useEffect(() => {
    QRCode.toDataURL(direct, { width: 320, margin: 2 }).then(setSrc, () => setSrc(null));
  }, [direct]);

  return (
    <figure className="rounded-lg border bg-white p-2 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
      {src && <img src={src} alt={`QR ${t.table} ${table}`} className="mx-auto w-full max-w-60" />}
      <figcaption className="text-xs text-stone-500">
        {t.qrHelp}
        <a href={direct} target="_blank" rel="noreferrer" className="mt-1 block break-all text-sky-700 underline">
          {direct}
        </a>
        <span className="mt-2 block">
          {t.cardLink} <b className="break-all">{card}</b>
        </span>
        {/\/\/(localhost|127\.0\.0\.1)/.test(direct) && <span className="mt-2 block text-red-700">{t.localhostWarning}</span>}
      </figcaption>
    </figure>
  );
}

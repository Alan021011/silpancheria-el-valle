"use client";
// "Mis mesas": status grid of the assigned tables and the selected table's actions.
import { Banknote, CirclePlus, Plus, QrCode, RefreshCw, SmartphoneNfc } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { billLines, linesTotal, type BillTarget } from "@/lib/state/payments";
import type { TableSession } from "@/lib/state/model";
import { openVisit } from "@/lib/state/tables";
import { tableStatus, type TableStatus } from "@/lib/state/table-status";
import { Button, Card, money, useWaiter } from "./ui";

const STATUS_STYLE: Record<TableStatus, { bar: string; chip: string }> = {
  free: { bar: "border-wt-high", chip: "bg-wt-high text-wt-muted" },
  open: { bar: "border-wt-primary", chip: "bg-wt-soft text-wt-deep" },
  to_confirm: { bar: "border-wt-orange", chip: "bg-wt-peach text-wt-amber-ink" },
  cooking: { bar: "border-wt-amber-ink", chip: "bg-wt-soft text-wt-amber-ink" },
  ready: { bar: "border-wt-blue", chip: "bg-wt-blue-soft text-wt-blue-ink" },
  served: { bar: "border-wt-primary", chip: "bg-wt-soft text-wt-deep" },
  help: { bar: "border-wt-red", chip: "bg-wt-red-soft text-wt-red-ink" },
  bill: { bar: "border-wt-red", chip: "bg-wt-red-soft text-wt-red-ink" },
};

export function assignedTables(assignments: Record<number, string | null>, waiterId: string): number[] {
  return Object.entries(assignments)
    .filter(([, w]) => w === waiterId)
    .map(([t]) => Number(t));
}

interface Props {
  selected: number | null;
  onSelect: (table: number) => void;
  onCharge: (target: BillTarget) => void;
  onTakeOrder: (table: number) => void;
}

export function TablesTab({ selected, onSelect, onCharge, onTakeOrder }: Props) {
  const { view, waiterId, w, run } = useWaiter();
  const { call } = useApp();
  const tables = assignedTables(view.assignments, waiterId);
  const accountOf = (sessionId: string) =>
    linesTotal(billLines(view.orders.filter((o) => o.session_id === sessionId && o.status === "confirmed" && !o.bill_id)));
  const active = selected !== null && tables.includes(selected) ? selected : null;
  const visit = active === null ? undefined : openVisit(view, active);

  if (!tables.length) return <p className="text-center text-wt-muted">{w.noTables}</p>;

  return (
    <div className="space-y-4">
      <p className="text-sm text-wt-muted">{w.assigned(tables.length)}</p>
      <div className="grid grid-cols-2 gap-3">
        {tables.map((table) => {
          const status = tableStatus(view, table);
          const session = openVisit(view, table);
          return (
            <div
              key={table}
              className={`rounded-2xl border-t-8 bg-white p-4 shadow-sm ${STATUS_STYLE[status].bar} ${active === table ? "ring-2 ring-wt-primary" : ""}`}
            >
              <button type="button" onClick={() => onSelect(table)} className="block w-full text-left" aria-pressed={active === table}>
                <span className="block text-2xl font-bold">
                  {w.table} {table}
                </span>
                <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[status].chip}`}>
                  {w.status[status]}
                </span>
                {session && <span className="num mt-3 block text-lg font-bold">{money(accountOf(session.id))}</span>}
              </button>
              {!session && (
                <Button
                  tone="soft"
                  className="mt-3 w-full"
                  onClick={async () => {
                    if (await run(() => call("/api/tables", "POST", { table }))) onSelect(table);
                  }}
                >
                  <Plus size={18} /> {w.openTable}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {visit && <VisitPanel key={visit.id} visit={visit} total={accountOf(visit.id)} onCharge={onCharge} onTakeOrder={onTakeOrder} />}
    </div>
  );
}

function VisitPanel({ visit, total, onCharge, onTakeOrder }: { visit: TableSession; total: number } & Pick<Props, "onCharge" | "onTakeOrder">) {
  const { view, w, run } = useWaiter();
  const { call } = useApp();
  const [showQr, setShowQr] = useState(false);
  const orders = view.orders.filter((o) => o.session_id === visit.id);
  const blocked = orders.some(
    (o) => o.status === "pending" || (o.status === "confirmed" && o.tickets.some((t) => t.delivery !== "entregado")),
  );
  const patch = (action: "close" | "renew" | "disconnect") => run(() => call(`/api/tables/${visit.id}`, "PATCH", { action }));
  const actions = [
    { label: showQr ? w.hideQr : w.showQr, icon: QrCode, onClick: () => setShowQr((v) => !v) },
    { label: w.newCode, icon: RefreshCw, onClick: () => patch("renew") },
    { label: w.disconnect, icon: SmartphoneNfc, onClick: () => window.confirm(w.disconnectConfirm) && patch("disconnect") },
  ];

  return (
    <Card className="space-y-3">
      <h3 className="text-lg font-bold">
        {w.table} {visit.table}
      </h3>
      <div className="rounded-2xl bg-wt-low p-4 text-center">
        <div className="text-xs font-bold uppercase tracking-wider text-wt-muted">{w.tableCode}</div>
        <div className="num text-5xl font-bold tracking-[0.2em] text-wt-primary">{visit.code}</div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {actions.map((a) => (
          <button key={a.label} type="button" onClick={a.onClick} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-wt-soft px-1 text-xs font-bold">
            <a.icon size={20} className="text-wt-deep" />
            {a.label}
          </button>
        ))}
      </div>
      {showQr && <Qr table={visit.table} code={visit.code} />}
      <div className="flex items-center justify-between rounded-xl bg-wt-soft px-4 py-3">
        <span className="font-semibold text-wt-muted">{w.account}</span>
        <span className="num text-xl font-bold text-wt-primary">{money(total)}</span>
      </div>
      {total > 0 ? (
        <>
          <Button className="h-14 w-full text-base" disabled={blocked} onClick={() => onCharge({ kind: "mesa", session_id: visit.id })}>
            <Banknote size={20} /> {w.charge}
          </Button>
          {blocked && <p className="text-center text-xs text-wt-muted">{w.cantCharge}</p>}
        </>
      ) : (
        <Button tone="dangerSoft" className="w-full" onClick={() => patch("close")}>
          {w.closeTable}
        </Button>
      )}
      <Button tone="ghost" className="w-full" onClick={() => onTakeOrder(visit.table)}>
        <CirclePlus size={18} /> {w.takeOrder}
      </Button>
    </Card>
  );
}

/** Set NEXT_PUBLIC_BASE_URL when phones reach the app through another address. */
const baseUrl = () => process.env.NEXT_PUBLIC_BASE_URL || window.location.origin;

function Qr({ table, code }: { table: number; code: string }) {
  const { w } = useWaiter();
  const [src, setSrc] = useState<string | null>(null);
  const card = `${baseUrl()}/m/${table}`;
  const direct = `${card}?c=${code}`;

  useEffect(() => {
    QRCode.toDataURL(direct, { width: 320, margin: 2 }).then(setSrc, () => setSrc(null));
  }, [direct]);

  return (
    <figure className="rounded-xl border border-wt-high p-2 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
      {src && <img src={src} alt={`QR ${w.table} ${table}`} className="mx-auto w-full max-w-60" />}
      <figcaption className="text-xs text-wt-muted">
        {w.qrHelp}
        <a href={direct} target="_blank" rel="noreferrer" className="mt-1 block break-all text-wt-blue underline">
          {direct}
        </a>
        <span className="mt-2 block">
          {w.cardLink} <b className="break-all">{card}</b>
        </span>
        {/\/\/(localhost|127\.0\.0\.1)/.test(direct) && <span className="mt-2 block text-wt-red">{w.localhost}</span>}
      </figcaption>
    </figure>
  );
}

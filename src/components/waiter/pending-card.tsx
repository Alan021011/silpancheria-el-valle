"use client";
// A client order waiting for the waiter: approve, check at the table, edit or reject.
import { Check, Clock, Eye, Pencil, StickyNote, X } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import type { Quantities } from "@/lib/domain/types";
import { REJECT_REASONS, type Order, type RejectReason } from "@/lib/state/model";
import { MAX_NOTES } from "@/lib/state/orders";
import { ProductList, toItems } from "./product-list";
import { Button, Card, minutesSince, money, useNow, useWaiter } from "./ui";

export function PendingCard({ order }: { order: Order }) {
  const { w, run } = useWaiter();
  const { call, productName } = useApp();
  const now = useNow();
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const patch = (data: unknown) => run(() => call(`/api/orders/${order.id}`, "PATCH", data));
  const waited = minutesSince(order.created_at, now);

  return (
    <Card className="border-l-8 border-wt-orange">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold">{order.mode.replace("Mesa", w.table)}</span>
          <span className="rounded-full bg-wt-peach px-2 py-0.5 text-xs font-bold text-wt-amber-ink">#{order.id.replace("PED-", "")}</span>
        </div>
        <span className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${waited >= 3 ? "bg-wt-red-soft text-wt-red-ink" : "bg-wt-low text-wt-muted"}`}>
          <Clock size={14} /> {w.minutes(waited)}
        </span>
      </div>

      {order.verifying && <p className="mt-2 text-sm font-bold text-wt-amber-ink">👀 {w.verifying}</p>}

      {mode === "edit" ? (
        <EditOrder order={order} onDone={() => setMode("view")} />
      ) : (
        <>
          <ul className="my-3 space-y-1">
            {order.items.map((i) => (
              <li key={i.product_id}>
                <b>{i.qty}×</b> {productName(i.product_id)}
              </li>
            ))}
          </ul>
          {order.notes && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-wt-peach-soft p-3 text-sm font-semibold">
              <StickyNote size={16} /> {w.note}: {order.notes}
            </p>
          )}
          <div className="mb-3 flex items-center justify-between rounded-lg bg-wt-low px-3 py-2">
            <span className="text-sm font-semibold text-wt-muted">{w.total}</span>
            <span className="num text-lg font-bold">{money(order.total_bs)}</span>
          </div>

          {mode === "reject" ? (
            <RejectPanel onReject={(reason, disconnect) => patch({ action: "reject", reason, disconnect })} onCancel={() => setMode("view")} />
          ) : (
            <>
              <Button className="w-full" onClick={() => patch({ action: "confirm" })}>
                <Check size={18} /> {w.approve}
              </Button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {order.verifying ? (
                  <Button tone="soft" onClick={() => setMode("edit")}>
                    <Pencil size={16} /> {w.correct}
                  </Button>
                ) : (
                  <Button tone="soft" onClick={() => patch({ action: "verify" })}>
                    <Eye size={16} /> {w.verify}
                  </Button>
                )}
                <Button tone="dangerSoft" onClick={() => setMode("reject")}>
                  <X size={16} /> {w.reject}
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function EditOrder({ order, onDone }: { order: Order; onDone: () => void }) {
  const { w, run, view } = useWaiter();
  const { call } = useApp();
  const [qty, setQty] = useState<Quantities>(() => Object.fromEntries(order.items.map((i) => [i.product_id, i.qty])));
  const [notes, setNotes] = useState(order.notes);
  const items = toItems(qty);

  async function save() {
    if (await run(() => call(`/api/orders/${order.id}`, "PATCH", { action: "edit", items, notes }))) onDone();
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl bg-wt-low p-2">
      <ProductList qty={qty} onChange={setQty} prices={{ ...view.menuPrices, ...order.unit_prices }} />
      <label className="block text-sm font-semibold">
        {w.kitchenNote}
        <input value={notes} onChange={(e) => setNotes(e.target.value.slice(0, MAX_NOTES))} className="mt-1 h-12 w-full rounded-xl border border-wt-high bg-white px-3 text-base" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button tone="ghost" onClick={onDone}>
          {w.cancel}
        </Button>
        <Button onClick={save} disabled={!items.length}>
          {w.saveChanges}
        </Button>
      </div>
    </div>
  );
}

function RejectPanel({ onReject, onCancel }: { onReject: (r: RejectReason, disconnect: boolean) => void; onCancel: () => void }) {
  const { w } = useWaiter();
  const [disconnect, setDisconnect] = useState(false);
  return (
    <div className="space-y-2 rounded-xl bg-wt-red-soft/50 p-3">
      <p className="font-bold text-wt-red-ink">{w.rejectWhy}</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={disconnect} onChange={(e) => setDisconnect(e.target.checked)} className="mt-0.5 h-5 w-5" />
        {w.alsoDisconnect}
      </label>
      {REJECT_REASONS.map((r) => (
        <Button key={r} tone="dangerSoft" className="w-full bg-white" onClick={() => onReject(r, disconnect)}>
          {w.reasons[r]}
        </Button>
      ))}
      <Button tone="ghost" className="w-full" onClick={onCancel}>
        {w.cancel}
      </Button>
    </div>
  );
}

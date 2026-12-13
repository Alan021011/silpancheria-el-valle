"use client";
// The owner voided one of this waiter's orders: it stays on top of every tab
// until the waiter says they saw it.
import { Ban } from "lucide-react";
import { useApp } from "@/components/app-context";
import { isTakeaway } from "@/lib/domain/engine";
import { itemLabel } from "@/lib/domain/menu";
import { voidedOrders } from "@/lib/state/waiter-alerts";
import { Button, useWaiter } from "./ui";

export function VoidedNotices() {
  const { view, w, run } = useWaiter();
  const { call, lang } = useApp();
  return (
    <>
      {voidedOrders(view.orders).map((o) => (
        <article key={o.id} className="mb-3 rounded-2xl border-l-8 border-wt-red bg-wt-red-soft p-4" role="alert">
          <p className="flex items-center gap-2 text-lg font-bold text-wt-red-ink">
            <Ban size={20} /> {w.voided} #{o.id.replace("PED-", "")} · {isTakeaway(o.mode) ? w.takeaway : o.mode.replace("Mesa", w.table)}
          </p>
          <p className="text-sm">{o.items.map((i) => `${i.qty}× ${itemLabel(i, lang)}`).join(" · ")}</p>
          <p className="mb-3 text-sm text-wt-red-ink">{o.cancel_reason}</p>
          <Button tone="danger" className="w-full" onClick={() => run(() => call(`/api/orders/${o.id}`, "PATCH", { action: "cancel_ack" }))}>
            {w.gotIt}
          </Button>
        </article>
      ))}
    </>
  );
}

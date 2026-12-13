"use client";
// "Atención": everything that needs the waiter now.
import { Banknote, BellRing, ClipboardClock, ConciergeBell, Footprints } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Elapsed } from "@/components/elapsed";
import { isTakeaway } from "@/lib/domain/engine";
import { itemLabel } from "@/lib/domain/menu";
import type { BillTarget } from "@/lib/state/payments";
import { ticketWait } from "@/lib/state/times";
import { readyTickets, voidedOrders } from "@/lib/state/waiter-alerts";
import { PendingCard } from "./pending-card";
import { Button, Card, minutesSince, money, SectionTitle, useNow, useWaiter } from "./ui";

export function ServiceTab({ onCharge }: { onCharge: (target: BillTarget) => void }) {
  const { view, w, run } = useWaiter();
  const { call, lang } = useApp();
  const now = useNow();

  const pending = view.orders.filter((o) => o.status === "pending");
  const calls = view.calls.filter((c) => c.status !== "done");
  const ready = readyTickets(view.orders);
  const takeaway = view.orders.filter((o) => isTakeaway(o.mode) && o.status === "confirmed" && !o.bill_id);
  const place = (mode: string) => (isTakeaway(mode) ? w.takeaway : mode.replace("Mesa", w.table));

  const counters = [
    { n: pending.length, label: w.toConfirm, icon: ClipboardClock, tone: "bg-wt-peach text-wt-amber-ink" },
    { n: calls.length, label: w.calls, icon: BellRing, tone: "bg-wt-red-soft text-wt-red-ink" },
    { n: ready.length, label: w.toServe, icon: ConciergeBell, tone: "bg-wt-blue-soft text-wt-blue-ink" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2">
        {counters.map((c) => (
          <div key={c.label} className={`rounded-2xl p-3 ${c.tone}`}>
            <div className="flex items-center justify-between">
              <c.icon size={20} />
              <span className="num text-xl font-bold">{c.n}</span>
            </div>
            <div className="mt-3 text-xs font-bold leading-tight">{c.label}</div>
          </div>
        ))}
      </div>

      {!pending.length && !calls.length && !ready.length && !takeaway.length && !voidedOrders(view.orders).length && <p className="text-center text-wt-muted">{w.allClear}</p>}

      {pending.length > 0 && (
        <section>
          <SectionTitle dot="bg-wt-orange">{w.toConfirm}</SectionTitle>
          <div className="space-y-3">
            {pending.map((o) => (
              <PendingCard key={o.id} order={o} />
            ))}
          </div>
        </section>
      )}

      {calls.length > 0 && (
        <section>
          <SectionTitle dot="bg-wt-red">{w.callsTitle}</SectionTitle>
          <div className="space-y-3">
            {calls.map((c) => (
              <article key={c.id} className="rounded-2xl border-l-8 border-wt-red bg-wt-peach-soft p-4">
                <p className="text-lg font-bold">
                  {w.table} {c.table} {c.reason === "cuenta" ? w.asksBill : w.asksHelp}
                </p>
                <p className="mb-3 text-sm text-wt-red-ink">
                  {c.pay_with ? `${w.willPay} ${w.methods[c.pay_with]} · ` : ""}
                  {w.minutes(minutesSince(c.created_at, now))}
                </p>
                <p className="mb-3">
                  <Elapsed since={c.created_at} limitMin={view.settings.limits.mesero} />
                </p>
                <Button tone="danger" className="w-full" onClick={() => run(() => call(`/api/calls/${c.id}`, "PATCH"))}>
                  <Footprints size={18} /> {c.status === "pending" ? w.going : w.attended}
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}

      {ready.length > 0 && (
        <section>
          <SectionTitle dot="bg-wt-blue">{w.readyTitle}</SectionTitle>
          <div className="space-y-3">
            {ready.map((t) => (
              <article key={`${t.order.id}-${t.area}`} className="rounded-2xl border-l-8 border-wt-blue bg-wt-blue-pale p-4">
                <p className="mb-2 font-bold text-wt-blue-ink">
                  <span className="mr-2 rounded-full bg-wt-blue px-2 py-0.5 text-xs text-white">#{t.order.id.replace("PED-", "")}</span>
                  {t.area === "Cocina" ? w.kitchen : w.bar} · {place(t.order.mode)}
                </p>
                <p className="mb-2">
                  <Elapsed since={ticketWait(t.order, t)?.since} limitMin={view.settings.limits.mesero} />
                </p>
                <ul className="mb-3 rounded-xl bg-white/80 p-3">
                  {t.items.map((i) => (
                    <li key={i.product_id}>
                      <b>{i.qty}×</b> {itemLabel(i, lang)}
                    </li>
                  ))}
                </ul>
                <Button
                  tone="ready"
                  className="w-full"
                  onClick={() => run(() => call(`/api/orders/${t.order.id}`, "PATCH", { action: "deliver", area: t.area }))}
                >
                  <ConciergeBell size={18} /> {t.delivery === null ? w.bringIt : w.handOver}
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}

      {takeaway.length > 0 && (
        <section>
          <SectionTitle dot="bg-wt-primary">{w.takeawayUnpaid}</SectionTitle>
          <div className="space-y-3">
            {takeaway.map((o) => (
              <Card key={o.id} className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold">#{o.id.replace("PED-", "")}</div>
                  <div className="num text-lg font-bold text-wt-primary">{money(o.total_bs)}</div>
                </div>
                <Button onClick={() => onCharge({ kind: "llevar", order_id: o.id })}>
                  <Banknote size={18} /> {w.charge}
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

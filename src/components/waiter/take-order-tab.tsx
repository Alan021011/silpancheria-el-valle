"use client";
// The traditional way: the diner orders aloud and the waiter sends it to the kitchen.
import { Send } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { cartToItems } from "@/lib/domain/menu";
import { TAKEAWAY, type Quantities } from "@/lib/domain/types";
import type { BillTarget } from "@/lib/state/payments";
import { MAX_NOTES, type Order } from "@/lib/state/model";
import { ProductList } from "./product-list";
import { assignedTables } from "./tables-tab";
import { Button, money, useWaiter } from "./ui";

interface Props {
  /** "Mesa N" or "Para llevar". */
  mode: string | null;
  onMode: (mode: string) => void;
  onCharge: (target: BillTarget) => void;
}

export function TakeOrderTab({ mode, onMode, onCharge }: Props) {
  const { view, waiterId, w, run } = useWaiter();
  const { call } = useApp();
  const [qty, setQty] = useState<Quantities>({});
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Only the waiter's own tables can be chosen, so every order has an account.
  const destinations = [...assignedTables(view.assignments, waiterId).map((t) => `Mesa ${t}`), TAKEAWAY];
  const chosen = mode && destinations.includes(mode) ? mode : null;
  const items = cartToItems(qty);
  const total = items.reduce((s, i) => s + view.menuPrices[i.product_id] * i.qty, 0);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const label = (d: string) => (d === TAKEAWAY ? w.takeaway : d.replace("Mesa", w.table));

  async function send() {
    if (!chosen) return;
    setBusy(true);
    setSent(null);
    let order: Order | undefined;
    const done = await run(async () => {
      order = (await call("/api/orders", "POST", { items, mode: chosen, notes })) as Order;
    });
    setBusy(false);
    if (!done || !order) return;
    setQty({});
    setNotes("");
    setSent(`${w.sent}: #${order.id.replace("PED-", "")}`);
    // Takeaway is charged when it is ordered.
    if (chosen === TAKEAWAY) onCharge({ kind: "llevar", order_id: order.id });
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {destinations.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onMode(d)}
            aria-pressed={chosen === d}
            className={`min-h-11 whitespace-nowrap rounded-full px-4 text-sm font-bold ${chosen === d ? "bg-wt-primary text-white" : "bg-wt-high"}`}
          >
            {label(d)}
          </button>
        ))}
      </div>

      {sent && (
        <p className="rounded-xl bg-wt-blue-soft p-3 text-sm font-bold text-wt-blue-ink" role="status">
          ✓ {sent}
        </p>
      )}

      <ProductList qty={qty} onChange={setQty} />

      <label className="block text-sm font-semibold">
        {w.kitchenNote}
        <input value={notes} onChange={(e) => setNotes(e.target.value.slice(0, MAX_NOTES))} className="mt-1 h-12 w-full rounded-xl border border-wt-high bg-white px-3 text-base" />
      </label>

      <div className="fixed inset-x-0 bottom-[68px] z-10 mx-auto max-w-md bg-wt-bg/95 p-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="mb-2 flex justify-between text-sm font-bold">
          <span>
            {chosen ? label(chosen) : "—"} · {w.products(count)}
          </span>
          <span className="num text-base">{money(total)}</span>
        </div>
        <Button className="w-full" disabled={!chosen || !items.length || busy} onClick={send}>
          <Send size={18} /> {w.sendKitchen}
        </Button>
      </div>
    </div>
  );
}

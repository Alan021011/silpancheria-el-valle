"use client";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { ServiceBoard } from "@/components/waiter/service-board";
import { TablesPanel } from "@/components/waiter/tables-panel";
import { TakeOrder } from "@/components/waiter/take-order";

type Tab = "service" | "tables" | "takeOrder";

export default function Waiter() {
  const { t, state } = useApp();
  const [tab, setTab] = useState<Tab>("service");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<unknown>) => {
    setError(null);
    fn().catch((e: Error) => setError(e.message));
  };

  const inbox = state
    ? state.orders.filter((o) => o.status === "pending").length +
      state.calls.filter((c) => c.status === "pending").length +
      state.orders.flatMap((o) => o.tickets).filter((tk) => tk.status === "Listo" && tk.delivery === null).length
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["service", "tables", "takeOrder"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === k ? "bg-amber-900 text-white" : "border bg-white"}`}
          >
            {t[k]}
            {k === "service" && inbox > 0 && <span className="ml-2 rounded-full bg-red-600 px-2 text-xs text-white">{inbox}</span>}
          </button>
        ))}
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {t.error}: {error}
        </p>
      )}
      {tab === "service" && <ServiceBoard run={run} />}
      {tab === "tables" && <TablesPanel run={run} />}
      {tab === "takeOrder" && <TakeOrder />}
    </div>
  );
}

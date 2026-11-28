"use client";
// The waiter's inbox: calls, client orders to confirm and tickets ready to serve.
import { useApp } from "@/components/app-context";
import { bs, Card } from "@/components/shell";
import type { Area, OrderItem } from "@/lib/domain/types";

type Run = (fn: () => Promise<unknown>) => void;

export function ServiceBoard({ run }: { run: Run }) {
  const { t, state, call, productName } = useApp();
  if (!state) return null;

  const calls = state.calls.filter((c) => c.status !== "done");
  const pending = state.orders.filter((o) => o.status === "pending");
  const ready = state.orders.flatMap((o) =>
    o.tickets.filter((tk) => tk.status === "Listo" && tk.delivery !== "entregado").map((tk) => ({ ...tk, order: o })),
  );

  const items = (list: OrderItem[]) => (
    <ul className="my-2 text-sm">
      {list.map((i) => (
        <li key={i.product_id}>
          <b>{i.qty}×</b> {productName(i.product_id)}
        </li>
      ))}
    </ul>
  );
  const tableName = (mode: string) => (mode === "Para llevar" ? `🥡 ${t.takeaway}` : mode.replace("Mesa", t.table));
  const patchOrder = (id: string, data: unknown) => run(() => call(`/api/orders/${id}`, "PATCH", data));
  const empty = <p className="text-sm text-stone-400">{t.nothing}</p>;
  const reasons = [t.noStock, t.duplicated, t.askMe];
  // The client reads the reason on their phone, so it is stored in Spanish.
  const reasonsEs = ["Sin stock", "Pedido duplicado", "Consulta con tu mesero"];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title={`✅ ${t.toConfirm} (${pending.length})`} className={pending.length ? "border-amber-400" : ""}>
        {pending.length === 0 && empty}
        <div className="space-y-3">
          {pending.map((o) => (
            <div key={o.id} className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3">
              <div className="flex justify-between text-sm font-semibold">
                <span>#{o.id.replace("PED-", "")}</span>
                <span>{tableName(o.mode)}</span>
              </div>
              {items(o.items)}
              <div className="num mb-2 text-sm font-bold">{bs(o.total_bs)}</div>
              <button onClick={() => patchOrder(o.id, { action: "confirm" })} className="w-full rounded-lg bg-emerald-700 py-2 text-sm font-semibold text-white">
                ✓ {t.confirm}
              </button>
              <div className="mt-2 text-xs text-stone-500">{t.rejectBecause}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {reasons.map((label, i) => (
                  <button
                    key={label}
                    onClick={() => patchOrder(o.id, { action: "reject", reason: reasonsEs[i] })}
                    className="rounded-full border border-red-300 bg-white px-2 py-1 text-xs text-red-700"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={`🔔 ${t.calls} (${calls.length})`} className={calls.length ? "border-red-300" : ""}>
        {calls.length === 0 && empty}
        <div className="space-y-3">
          {calls.map((c) => (
            <div key={c.id} className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
              <div className="text-sm font-semibold">
                {t.table} {c.table}
              </div>
              <div className="mb-2 text-sm">{c.reason === "cuenta" ? t.callBill : t.callHelp}</div>
              <button onClick={() => run(() => call(`/api/calls/${c.id}`, "PATCH"))} className="w-full rounded-lg bg-amber-900 py-2 text-sm font-semibold text-white">
                {c.status === "pending" ? t.going : t.attended}
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card title={`🚶 ${t.toDeliver} (${ready.length})`} className={ready.length ? "border-emerald-400" : ""}>
        {ready.length === 0 && empty}
        <div className="space-y-3">
          {ready.map((tk) => (
            <div key={`${tk.order.id}-${tk.area}`} className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3">
              <div className="flex justify-between text-sm font-semibold">
                <span>
                  #{tk.order.id.replace("PED-", "")} · {tk.area === "Cocina" ? t.kitchen : t.bar}
                </span>
                <span>{tableName(tk.order.mode)}</span>
              </div>
              {items(tk.items)}
              <button
                onClick={() => patchOrder(tk.order.id, { action: "deliver", area: tk.area satisfies Area })}
                className="w-full rounded-lg bg-amber-900 py-2 text-sm font-semibold text-white"
              >
                {tk.delivery === null ? t.bringIt : t.delivered}
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

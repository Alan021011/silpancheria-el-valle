"use client";
// "Cobrar": the consolidated account and how it was paid. Validation reuses the
// same function the server applies.
import { ArrowLeft, Banknote, CircleCheck, CreditCard, Plus, QrCode } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { billLines, linesTotal, settlePayments, type BillTarget, type PaymentInput } from "@/lib/state/payments";
import { cents, PAY_METHODS, type Bill, type PayMethod } from "@/lib/state/model";
import { Button, Card, money, useWaiter } from "./ui";

const ICONS = { efectivo: Banknote, qr: QrCode, tarjeta: CreditCard } as const;

interface Line {
  key: number;
  method: PayMethod;
  amount: string;
  received: string;
  verified: boolean;
}

const newLine = (key: number, amount: number): Line => ({ key, method: "efectivo", amount: amount.toFixed(2), received: "", verified: false });

const num = (s: string) => Number(s.replace(",", "."));

/** With a single line the amount is the whole total; cash defaults to exact. */
function toInput(l: Line, single: boolean, total: number): PaymentInput {
  const amount = single ? total : num(l.amount);
  return {
    method: l.method,
    amount_bs: amount,
    received_bs: l.method === "efectivo" ? (l.received === "" ? amount : num(l.received)) : undefined,
    verified: l.verified,
  };
}

export function PayScreen({ target, onClose }: { target: BillTarget; onClose: () => void }) {
  const { view, w, run } = useWaiter();
  const { call, productName } = useApp();
  const orders = view.orders.filter(
    (o) => (target.kind === "mesa" ? o.session_id === target.session_id : o.id === target.order_id) && o.status === "confirmed" && !o.bill_id,
  );
  const lines = billLines(orders);
  const total = cents(linesTotal(lines)) / 100;
  const session = target.kind === "mesa" ? view.sessions.find((s) => s.id === target.session_id) : undefined;
  const preference = session ? [...view.calls].reverse().find((c) => c.session_id === session.id && c.pay_with)?.pay_with : undefined;
  const [payments, setPayments] = useState<Line[]>(() => [newLine(1, total)]);
  const [paid, setPaid] = useState<Bill | null>(null);
  const [busy, setBusy] = useState(false);

  const title = session ? `${w.chargeTitle} · ${w.table} ${session.table}` : `${w.chargeTitle} · ${w.takeaway}`;
  if (paid) return <Done bill={paid} onClose={onClose} />;

  const single = payments.length === 1;
  const inputs = payments.map((l) => toInput(l, single, total));
  let problem: string | null = null;
  try {
    settlePayments(total, inputs);
  } catch (e) {
    problem = (e as Error).message;
  }

  const patch = (key: number, change: Partial<Line>) => setPayments((list) => list.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const addLine = () =>
    setPayments((list) => {
      // Splitting: the new line starts with whatever is still missing.
      const first = list.length === 1 ? [{ ...list[0], amount: (total / 2).toFixed(2), received: "" }] : list;
      const missing = Math.max(0, total - first.reduce((s, l) => s + num(l.amount), 0));
      return [...first, newLine(Math.max(...first.map((l) => l.key)) + 1, missing)];
    });

  async function register() {
    setBusy(true);
    await run(async () => {
      setPaid((await call("/api/bills", "POST", { target, payments: inputs })) as Bill);
    });
    setBusy(false);
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-xl text-wt-deep" aria-label={w.later}>
          <ArrowLeft />
        </button>
        <h1 className="text-lg font-bold">{title}</h1>
      </div>

      <Card>
        <h2 className="mb-2 font-bold">{w.detail}</h2>
        <ul>
          {lines.map((l) => (
            <li key={`${l.product_id}-${l.unit_price_bs}`} className="flex justify-between gap-3 py-1">
              <span>
                <b className="text-wt-deep">{l.qty} ×</b> {productName(l.product_id)}
              </span>
              <span className="num whitespace-nowrap font-bold">{money(l.subtotal_bs)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t-2 border-wt-high pt-3">
          <span className="text-xs font-bold uppercase tracking-wider text-wt-muted">{w.totalDue}</span>
          <span className="num text-3xl font-black text-wt-deep">{money(total)}</span>
        </div>
      </Card>

      {preference && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-wt-peach-soft p-4">
          <p className="text-sm font-semibold text-wt-amber-ink">
            {w.preference} {w.methods[preference]}
          </p>
          {single && payments[0].method !== preference && (
            <Button tone="soft" className="min-h-11 bg-white" onClick={() => patch(payments[0].key, { method: preference })}>
              {w.use} {w.methods[preference]}
            </Button>
          )}
        </div>
      )}

      {payments.map((l) => (
        <PaymentLine
          key={l.key}
          line={l}
          single={single}
          total={total}
          onChange={(change) => patch(l.key, change)}
          onRemove={() => setPayments((list) => list.filter((x) => x.key !== l.key))}
        />
      ))}

      {payments.length < 4 && (
        <Button tone="ghost" className="w-full" onClick={addLine}>
          <Plus size={18} /> {w.addPayment}
        </Button>
      )}
      <p className="text-center text-xs text-wt-muted">{w.internal}</p>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md bg-wt-bg/95 p-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        {problem && total > 0 && <p className="mb-2 text-center text-xs font-semibold text-wt-red">{problem}</p>}
        <Button className="h-14 w-full text-base" disabled={Boolean(problem) || busy || !orders.length} onClick={register}>
          <CircleCheck size={22} /> {target.kind === "mesa" ? w.registerTable : w.registerTakeaway}
        </Button>
      </div>
    </div>
  );
}

function PaymentLine({ line, single, total, onChange, onRemove }: { line: Line; single: boolean; total: number; onChange: (c: Partial<Line>) => void; onRemove: () => void }) {
  const { w } = useWaiter();
  const amount = single ? total : num(line.amount) || 0;
  const received = line.received === "" ? amount : num(line.received) || 0;
  const change = Math.max(0, (cents(received) - cents(amount)) / 100);
  const quick = [...new Set([amount, ...[10, 50, 100].map((step) => Math.ceil(amount / step) * step)])];
  const field = "num mt-1 h-12 w-full rounded-xl bg-wt-low px-3 text-lg font-bold";

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">{w.payment}</h2>
        {!single && (
          <button type="button" onClick={onRemove} className="min-h-11 text-sm font-bold text-wt-red">
            {w.remove}
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-wt-high p-1">
        {PAY_METHODS.map((m) => {
          const Icon = ICONS[m];
          const on = line.method === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onChange({ method: m, verified: false })}
              aria-pressed={on}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-sm font-bold ${on ? "bg-white text-wt-deep shadow-sm" : "text-wt-muted"}`}
            >
              <Icon size={22} />
              {w.methods[m]}
            </button>
          );
        })}
      </div>

      {(!single || line.method === "efectivo") && (
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-wt-muted">
              {w.amount}
              <input value={single ? total.toFixed(2) : line.amount} readOnly={single} onChange={(e) => onChange({ amount: e.target.value })} inputMode="decimal" className={field} />
            </label>
            {line.method === "efectivo" && (
              <label className="text-xs font-bold text-wt-deep">
                {w.received}
                <input value={line.received} placeholder={amount.toFixed(2)} onChange={(e) => onChange({ received: e.target.value })} inputMode="decimal" className={`${field} bg-wt-soft text-wt-deep`} />
              </label>
            )}
          </div>
          {line.method === "efectivo" && (
            <>
              <div className="flex flex-wrap gap-2" aria-label={w.quick}>
                {quick.map((q) => (
                  <button key={q} type="button" onClick={() => onChange({ received: String(q) })} className={`num min-h-11 flex-1 rounded-xl text-sm font-bold ${received === q ? "bg-wt-peach" : "bg-wt-high"}`}>
                    {q} Bs
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-wt-blue-pale p-4 text-wt-blue-ink">
                <span className="text-sm font-bold">{w.change}</span>
                <span className="num text-2xl font-black">{money(change)}</span>
              </div>
            </>
          )}
        </Card>
      )}

      {line.method === "qr" && (
        <label className="flex items-start gap-3 rounded-2xl bg-white p-4 text-sm font-semibold shadow-sm">
          <input type="checkbox" checked={line.verified} onChange={(e) => onChange({ verified: e.target.checked })} className="mt-0.5 h-6 w-6" />
          {w.qrVerified}
        </label>
      )}
      {line.method === "tarjeta" && <p className="rounded-2xl bg-white p-4 text-sm shadow-sm">{w.cardNote}</p>}
    </section>
  );
}

function Done({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { w } = useWaiter();
  const change = bill.payments.reduce((s, p) => s + (p.change_bs ?? 0), 0);
  return (
    <div className="space-y-4 pt-6 text-center" role="status">
      <CircleCheck size={64} className="mx-auto text-wt-primary" />
      <h1 className="text-2xl font-bold">{w.paidDone}</h1>
      <Card className="space-y-2">
        <div className="num text-3xl font-black text-wt-deep">{money(bill.total_bs)}</div>
        {bill.payments.map((p, i) => (
          <div key={i}>
            {w.methods[p.method]}: <b className="num">{money(p.amount_bs)}</b>
          </div>
        ))}
        {change > 0 && (
          <div className="rounded-xl bg-wt-blue-pale p-3 font-bold text-wt-blue-ink">
            {w.change}: {money(change)}
          </div>
        )}
        <p className="text-xs text-wt-muted">
          {bill.id} · {w.internal}
        </p>
      </Card>
      <Button className="w-full" onClick={onClose}>
        {w.done}
      </Button>
    </div>
  );
}

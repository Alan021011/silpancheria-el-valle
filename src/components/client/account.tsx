"use client";
// The diner's consolidated bill and, once paid, the closing receipt.
import { clientDict } from "@/lib/i18n-client";
import type { Lang } from "@/lib/i18n";
import type { ClientReceipt } from "@/lib/state/client-view";
import type { BillLine } from "@/lib/state/model";
import { productLabel } from "./order-timeline";

export function Account({ lines, total, lang }: { lines: BillLine[]; total: number; lang: Lang }) {
  const t = clientDict[lang];
  return (
    <div>
      <ul className="text-sm">
        {lines.map((l) => (
          <li key={`${l.product_id}-${l.unit_price_bs}`} className="flex justify-between gap-3 py-1">
            <span>
              {l.qty} × {productLabel(l.product_id, lang)}
            </span>
            <span className="num whitespace-nowrap">{l.subtotal_bs.toFixed(2)} Bs</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between border-t pt-2 text-lg font-bold">
        <span>{t.total}</span>
        <span className="num">{total.toFixed(2)} Bs</span>
      </div>
    </div>
  );
}

export function Receipt({ receipt, lang }: { receipt: ClientReceipt; lang: Lang }) {
  const t = clientDict[lang];
  return (
    <div className="space-y-4 p-4">
      <p className="rounded-2xl bg-emerald-700 p-5 text-center text-lg font-bold text-white" role="status">
        ✅ {t.paidTitle}
      </p>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <Account lines={receipt.lines} total={receipt.total_bs} lang={lang} />
        <p className="mt-3 text-sm text-stone-700">
          {t.paidWith}: {receipt.payments.map((p) => `${t.methods[p.method]} ${p.amount_bs.toFixed(2)} Bs`).join(" + ")}
        </p>
        <p className="mt-2 text-xs text-stone-500">
          {receipt.id} · {t.notInvoice}
        </p>
      </div>
    </div>
  );
}

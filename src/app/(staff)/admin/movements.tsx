"use client";
// History of purchases and waste, newest first. A mistyped entry is undone here
// and typed again; it stays in the list, crossed out.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card, fmtQty } from "@/components/shell";
import { catalog } from "@/lib/domain/catalog";
import { localDay } from "@/lib/domain/insights";
import { adminText } from "./text";

const unitOf = (id: string) => catalog.supplies.find((s) => s.id === id)!.unit;
const SHOWN = 30;

export function Movements() {
  const { t, lang, state, call, supplyName } = useApp();
  const x = adminText[lang];
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!state) return null;
  const moves = state.stockLog.slice(-SHOWN).reverse();

  async function undo(id: string) {
    setError(null);
    try {
      await call("/api/stock", "POST", { kind: "anular", id });
    } catch (e) {
      setError((e as Error).message);
    }
    setAsking(null);
  }

  return (
    <Card title={x.movesTitle}>
      {error && (
        <p className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700" role="alert">
          {t.error}: {error}
        </p>
      )}
      {moves.length === 0 ? (
        <p className="text-sm text-stone-600">{x.movesEmpty}</p>
      ) : (
        <ul className="max-h-96 overflow-y-auto text-sm">
          {moves.map((m) => (
            <li key={m.id} className="border-t py-2 first:border-0">
              <div className="flex items-center gap-3">
                <div className={`min-w-0 flex-1 ${m.voided_at ? "text-stone-500 line-through" : ""}`}>
                  <div>
                    <b>{x.kinds[m.kind]}</b> · {supplyName(m.supply_id)}
                  </div>
                  <div className="num text-stone-600">
                    {localDay(m.at)} · {m.kind === "compra" ? "+" : "−"}
                    {fmtQty(m.qty, unitOf(m.supply_id))} · {bs(m.value_bs)}
                    {m.reason && ` · ${m.reason}`}
                  </div>
                </div>
                {m.voided_at ? (
                  <span className="text-stone-600">{x.voided}</span>
                ) : (
                  asking !== m.id && (
                    <button type="button" onClick={() => setAsking(m.id)} className="min-h-11 rounded-lg border border-red-300 px-3 text-red-700">
                      {x.voidMove}
                    </button>
                  )
                )}
              </div>
              {asking === m.id && !m.voided_at && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3" role="alertdialog" aria-label={x.voidAsk}>
                  <span className="text-red-800">{x.voidAsk}</span>
                  <button type="button" onClick={() => undo(m.id)} className="min-h-11 rounded-lg bg-red-700 px-3 font-semibold text-white">
                    {x.voidYes}
                  </button>
                  <button type="button" onClick={() => setAsking(null)} className="min-h-11 rounded-lg border bg-white px-3">
                    {x.cancel}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

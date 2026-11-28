"use client";
import { useState } from "react";
import { useApp } from "./app-context";
import { bs, Card, fmtQty } from "./shell";
import { differingPurchases } from "@/lib/ai/compare";
import type { Plan, PlanMetrics, Recommendation } from "@/lib/ai/types";

const TEXT = {
  es: {
    formula: "Fórmula (sin IA)",
    same: "En este caso la IA propone comprar las mismas cantidades que la fórmula (diferencia de hasta 1%). Lo que añade son los ajustes de precio y la explicación.",
    differs: (n: number) => `La IA compra una cantidad distinta a la fórmula en ${n} insumo(s).`,
    ruleWhy: "Bajo el mínimo: reponer hasta el stock inicial.",
    formulaWhy: "Necesidad prevista + mínimo − stock actual.",
    method: "Demanda: promedio simple de unidades vendidas por día observado (historial del reto y pedidos de la app), más la merma diaria promedio.",
    days: "Días observados",
    takeaway: "Platos para llevar",
    changes: (name: string, latest: string, start: string) => `${name}: ${latest}% en el último cambio y ${start}% desde el primer precio del historial. La IA recibe los dos.`,
    aiLanguage: "",
    when: { hoy: "hoy", "mañana": "mañana", "esta semana": "esta semana" } as Record<string, string>,
  },
  en: {
    formula: "Formula (no AI)",
    same: "In this case the AI proposes the same purchase quantities as the formula (within 1%). What it adds is the price changes and the explanation.",
    differs: (n: number) => `The AI buys a different quantity than the formula for ${n} supply(ies).`,
    ruleWhy: "Below minimum: restock to the starting stock.",
    formulaWhy: "Forecast need + minimum − current stock.",
    method: "Demand: simple average of units sold per observed day (challenge history and app orders), plus average daily waste.",
    days: "Observed days",
    takeaway: "Takeaway dishes",
    changes: (name: string, latest: string, start: string) => `${name}: ${latest}% in the latest update and ${start}% since the first price on record. The AI receives both.`,
    aiLanguage: "The AI writes its explanation in Spanish.",
    when: { hoy: "today", "mañana": "tomorrow", "esta semana": "this week" } as Record<string, string>,
  },
};

export function RecommendationPanel() {
  const { t, state, call } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rec = state?.recommendations[0];

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      await call("/api/recommendations", "POST");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={`🤖 ${t.ai}`}
      right={
        <button onClick={generate} disabled={busy} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? t.generating : t.generate}
        </button>
      }
    >
      <p className="mb-4 text-sm text-stone-600">{t.aiDesc}</p>
      {err && <p className="mb-3 text-sm text-red-700">{err}</p>}
      {rec && <RecommendationView rec={rec} />}
    </Card>
  );
}

function RecommendationView({ rec }: { rec: Recommendation }) {
  const { t, call, lang, supplyName } = useApp();
  const x = TEXT[lang];
  const formula = rec.formula;
  const changed = rec.facts.supplies.filter((s) => Math.abs(s.latest_change_pct ?? 0) > 0.005);
  const rows: { label: string; get: (m: PlanMetrics) => string; better: (a: PlanMetrics, b: PlanMetrics) => boolean }[] = [
    { label: t.stockouts, get: (m) => String(m.stockouts.length), better: (a, b) => a.stockouts.length < b.stockouts.length },
    { label: t.belowMin, get: (m) => String(m.below_min_after.length), better: (a, b) => a.below_min_after.length < b.below_min_after.length },
    { label: t.purchaseCost, get: (m) => bs(m.purchase_cost_bs), better: () => false },
    { label: t.overstock, get: (m) => bs(m.overstock_bs), better: (a, b) => a.overstock_bs < b.overstock_bs - 0.01 },
    { label: t.avgMargin, get: (m) => `${m.avg_dish_margin_pct.toFixed(1)}%`, better: (a, b) => a.avg_dish_margin_pct > b.avg_dish_margin_pct + 0.01 },
  ];
  const ai = rec.ai_metrics;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-stone-100 px-2 py-0.5">{rec.id}</span>
        <span className="rounded-full bg-stone-100 px-2 py-0.5">{rec.source === "ai" ? rec.model : t.rule}</span>
        {rec.confidence && <span className="rounded-full bg-stone-100 px-2 py-0.5">{t.confidence}: {rec.confidence}</span>}
        {rec.usage && <span className="rounded-full bg-stone-100 px-2 py-0.5">tokens: {rec.usage.input_tokens} in · {rec.usage.output_tokens} out</span>}
        {rec.ai && <StatusBadge rec={rec} />}
      </div>
      {rec.error && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">⚠️ {rec.error}</p>}
      {rec.ai && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
          {rec.ai.summary}
          {x.aiLanguage && <span className="mt-1 block text-xs text-stone-600">{x.aiLanguage}</span>}
        </p>
      )}

      <table className="num w-full text-sm">
        <thead className="text-left text-stone-500">
          <tr><th className="py-1">{t.metric}</th><th>{t.rule}</th>{formula && <th>{x.formula}</th>}{ai && <th>{t.aiPlan}</th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t">
              <td className="py-1.5">{r.label}</td>
              <td>{r.get(rec.rule.metrics)}</td>
              {formula && <td>{r.get(formula.metrics)}</td>}
              {ai && <td className={r.better(ai, rec.rule.metrics) ? "font-bold text-emerald-700" : ""}>{r.get(ai)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {rec.ai && formula && (
        <p className="rounded-lg bg-stone-100 p-3 text-sm">
          {differingPurchases(rec.ai, formula.plan) === 0 ? x.same : x.differs(differingPurchases(rec.ai, formula.plan))}
        </p>
      )}
      {changed.map((s) => (
        <p key={s.supply_id} className="text-sm text-stone-700">
          {x.changes(supplyName(s.supply_id), s.latest_change_pct.toFixed(2), s.price_change_pct.toFixed(2))}
        </p>
      ))}

      <div className="grid gap-4 lg:grid-cols-3">
        <PlanView title={t.rule} plan={rec.rule.plan} why={x.ruleWhy} />
        {formula && <PlanView title={x.formula} plan={formula.plan} why={x.formulaWhy} />}
        {rec.ai && <PlanView title={t.aiPlan} plan={rec.ai} highlight />}
      </div>

      {rec.warnings.length > 0 && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm">
          <b>{t.warnings}</b>
          <ul className="ml-5 list-disc">{rec.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}

      <details className="text-sm text-stone-600">
        <summary className="cursor-pointer">{t.assumptions}</summary>
        <p className="mt-2">{x.method}</p>
        <p>
          {x.days}: {rec.facts.days_observed.join(", ")} · {x.takeaway}: {(rec.facts.takeaway_dish_share * 100).toFixed(0)}%
        </p>
      </details>

      {rec.status === "pending" && rec.ai && (
        <div className="flex gap-2">
          <button onClick={() => call(`/api/recommendations/${rec.id}`, "PATCH", { decision: "approved" })} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
            ✓ {t.approve}
          </button>
          <button onClick={() => call(`/api/recommendations/${rec.id}`, "PATCH", { decision: "rejected" })} className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-700">
            ✕ {t.reject}
          </button>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ rec }: { rec: Recommendation }) {
  const { t } = useApp();
  const map = {
    pending: ["bg-amber-200 text-amber-950", t.pending],
    approved: ["bg-emerald-600 text-white", t.approved],
    rejected: ["bg-red-600 text-white", t.rejected],
  } as const;
  const [cls, label] = map[rec.status];
  return <span className={`rounded-full px-2 py-0.5 ${cls}`}>{label}</span>;
}

/** `why` replaces the per-line reasons of the plans that code produces, so they translate. */
function PlanView({ title, plan, highlight, why }: { title: string; plan: Plan; highlight?: boolean; why?: string }) {
  const { t, supplyName, productName, lang } = useApp();
  const raises = plan.price_actions.filter((a) => a.action === "raise");
  return (
    <div className={`rounded-xl border p-3 ${highlight ? "border-emerald-300" : "border-stone-200"}`}>
      <h3 className="mb-2 font-semibold">{title}</h3>
      {why && <p className="mb-2 text-xs text-stone-600">{why}</p>}
      <div className="text-xs font-semibold uppercase text-stone-500">{t.purchases}</div>
      {plan.purchases.length === 0 ? <p className="text-sm">{t.none}</p> : (
        <ul className="mb-3 space-y-1 text-sm">
          {plan.purchases.map((p) => (
            <li key={p.supply_id}>
              <b>{supplyName(p.supply_id)}</b>: {fmtQty(p.qty, p.unit)} · {TEXT[lang].when[p.when] ?? p.when} · {bs(p.est_cost_bs)}
              {!why && p.reason && <div className="text-xs text-stone-500">{p.reason}</div>}
            </li>
          ))}
        </ul>
      )}
      <div className="text-xs font-semibold uppercase text-stone-500">{t.priceActions}</div>
      {raises.length === 0 ? <p className="text-sm">{t.keep}</p> : (
        <ul className="space-y-1 text-sm">
          {raises.map((a) => (
            <li key={a.product_id}>
              <b>{productName(a.product_id)}</b>: {t.raise} {bs(a.new_price_bs!)}
              {a.reason && <div className="text-xs text-stone-500">{a.reason}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

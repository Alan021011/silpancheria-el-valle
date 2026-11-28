"use client";
import { useState } from "react";
import { useApp } from "./app-context";
import { bs, Card, fmtQty } from "./shell";
import type { Plan, PlanMetrics, Recommendation } from "@/lib/ai/types";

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
      {rec && <RecommendationView key={rec.id} rec={rec} />}
      {(state?.recommendations.length ?? 0) > 1 && (
        <div className="mt-4 text-sm">
          <h3 className="font-semibold">{t.history}</h3>
          <ul>
            {state!.recommendations.slice(1).map((r) => (
              <li key={r.id} className="flex flex-wrap gap-2 border-t py-1">
                <span>{new Date(r.created_at).toLocaleString("es-BO")}</span>
                <span>{r.status === "pending" ? t.pending : r.status === "approved" ? t.approved : t.rejected}</span>
                {r.note && <span className="text-stone-500">“{r.note}”</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function RecommendationView({ rec }: { rec: Recommendation }) {
  const { t, call } = useApp();
  const rows: { label: string; get: (m: PlanMetrics) => string; better: (a: PlanMetrics, b: PlanMetrics) => boolean }[] = [
    { label: t.stockouts, get: (m) => String(m.stockouts.length), better: (a, b) => a.stockouts.length < b.stockouts.length },
    { label: t.belowMin, get: (m) => String(m.below_min_after.length), better: (a, b) => a.below_min_after.length < b.below_min_after.length },
    { label: t.purchaseCost, get: (m) => bs(m.purchase_cost_bs), better: () => false },
    { label: t.overstock, get: (m) => bs(m.overstock_bs), better: (a, b) => a.overstock_bs < b.overstock_bs - 0.01 },
    { label: t.avgMargin, get: (m) => `${m.avg_dish_margin_pct.toFixed(1)}%`, better: (a, b) => a.avg_dish_margin_pct > b.avg_dish_margin_pct + 0.01 },
  ];
  const ai = rec.ai_metrics;
  const [note, setNote] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const review = (decision: "approved" | "rejected") =>
    call(`/api/recommendations/${rec.id}`, "PATCH", { decision, note }).catch((e) => setReviewError((e as Error).message));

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
      {rec.ai && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">{rec.ai.summary}</p>}

      <table className="num w-full text-sm">
        <thead className="text-left text-stone-500">
          <tr><th className="py-1">{t.metric}</th><th>{t.rule}</th>{ai && <th>{t.aiPlan}</th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t">
              <td className="py-1.5">{r.label}</td>
              <td>{r.get(rec.rule.metrics)}</td>
              {ai && <td className={r.better(ai, rec.rule.metrics) ? "font-bold text-emerald-700" : ""}>{r.get(ai)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid gap-4 lg:grid-cols-2">
        <PlanView title={t.rule} plan={rec.rule.plan} />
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
        <p className="mt-2">{rec.facts.demand_method}</p>
        <p>Días observados: {rec.facts.days_observed.join(", ")} · Para llevar: {(rec.facts.takeaway_dish_share * 100).toFixed(0)}% de platos</p>
      </details>

      {rec.status !== "pending" && rec.note && <p className="text-sm text-stone-600">{t.note}: “{rec.note}”</p>}
      {reviewError && <p role="alert" className="text-sm text-red-700">{reviewError}</p>}
      {rec.status === "pending" && rec.ai && <p className="text-xs text-stone-500">{t.approveEffect}</p>}
      {rec.status === "pending" && rec.ai && (
        <div className="flex flex-wrap gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={t.note} aria-label={t.note} className="min-w-48 flex-1 rounded-lg border px-3 py-2 text-sm" />
          <button onClick={() => review("approved")} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
            ✓ {t.approve}
          </button>
          <button onClick={() => review("rejected")} className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-700">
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

function PlanView({ title, plan, highlight }: { title: string; plan: Plan; highlight?: boolean }) {
  const { t, supplyName, productName } = useApp();
  const raises = plan.price_actions.filter((a) => a.action === "raise");
  return (
    <div className={`rounded-xl border p-3 ${highlight ? "border-emerald-300" : "border-stone-200"}`}>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <div className="text-xs font-semibold uppercase text-stone-500">{t.purchases}</div>
      {plan.purchases.length === 0 ? <p className="text-sm">{t.none}</p> : (
        <ul className="mb-3 space-y-1 text-sm">
          {plan.purchases.map((p) => (
            <li key={p.supply_id}>
              <b>{supplyName(p.supply_id)}</b>: {fmtQty(p.qty, p.unit)} · {p.when} · {bs(p.est_cost_bs)}
              {p.reason && <div className="text-xs text-stone-500">{p.reason}</div>}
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

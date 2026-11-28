// Runs the official case against a running server N times with the real model
// and compares it with two non-AI baselines. Each run is a billed API call.
// WARNING: it resets the app state.
//   node scripts/evaluate-ai.mjs [baseUrl] [runs]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const runs = Number(process.argv[3] ?? 5);
const testCase = JSON.parse(readFileSync(new URL("../data/caso_practico.json", import.meta.url), "utf8"));

async function post(path, body = {}) {
  const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await r.json();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${json.error}`);
  return json;
}

await post("/api/reset");
await post("/api/prices", { supply_id: testCase.price_update.supply_id, unit_price_bs: testCase.price_update.to_unit_price_bs });
for (const o of testCase.orders) await post("/api/orders", { mode: o.mode, items: o.items });

const results = [];
for (let i = 0; i < runs; i++) {
  const started = Date.now();
  const rec = await post("/api/recommendations");
  results.push({ seconds: (Date.now() - started) / 1000, rec });
  console.log(`run ${i + 1}/${runs}: ${rec.source}${rec.error ? ` (${rec.error})` : ""}`);
}

const facts = results[0].rec.facts;
// Second baseline without AI: buy exactly what covers tomorrow's forecast plus the minimum.
const formula = {};
for (const s of facts.supplies) {
  const qty = s.need_next_day + s.min_stock - s.stock;
  if (qty > 1e-9) formula[s.supply_id] = s.unit === "unid" ? Math.ceil(qty) : Math.round(qty);
}

const rows = results.map(({ seconds, rec }, i) => {
  const bought = Object.fromEntries((rec.ai?.purchases ?? []).map((p) => [p.supply_id, p.qty]));
  const ids = new Set([...Object.keys(bought), ...Object.keys(formula)]);
  const maxDiffPct = Math.max(0, ...[...ids].map((id) => (Math.abs((bought[id] ?? 0) - (formula[id] ?? 0)) / (formula[id] ?? bought[id])) * 100));
  return {
    run: i + 1,
    source: rec.source,
    seconds: Number(seconds.toFixed(1)),
    tokens_in: rec.usage?.input_tokens ?? null,
    tokens_out: rec.usage?.output_tokens ?? null,
    warnings: rec.warnings.length,
    below_min_after: rec.ai_metrics?.below_min_after.length ?? null,
    purchase_cost_bs: rec.ai_metrics ? Number(rec.ai_metrics.purchase_cost_bs.toFixed(2)) : null,
    max_qty_diff_vs_formula_pct: rec.ai ? Number(maxDiffPct.toFixed(1)) : null,
    avg_dish_margin_pct: rec.ai_metrics ? Number(rec.ai_metrics.avg_dish_margin_pct.toFixed(2)) : null,
    prices: Object.fromEntries((rec.ai?.price_actions ?? []).filter((a) => a.action === "raise").map((a) => [a.product_id, a.new_price_bs])),
  };
});

const rule = results[0].rec.rule.metrics;
const out = {
  generated_at: new Date().toISOString(),
  model: results.find((r) => r.rec.model)?.rec.model ?? null,
  scenario: "official case (data/caso_practico.json)",
  traditional_rule: { below_min_after: rule.below_min_after, purchase_cost_bs: rule.purchase_cost_bs, avg_dish_margin_pct: rule.avg_dish_margin_pct },
  forecast_formula_purchases: formula,
  runs: rows,
  sample_recommendation: results[0].rec,
};
mkdirSync(new URL("../docs/evidence/", import.meta.url), { recursive: true });
writeFileSync(new URL("../docs/evidence/ai-eval-raw.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.table(rows.map((r) => ({ ...r, prices: JSON.stringify(r.prices) })));
console.log("formula without AI:", JSON.stringify(formula));

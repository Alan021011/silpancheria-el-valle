// Orchestrates one recommendation: facts -> rule baseline -> Claude -> guardrails -> metrics.
// If the model is unavailable, the admin still gets the rule plan, clearly labeled.
import type { AppState } from "../state/state";
import { aiConfigured, modelName, planWithOpenAI, type ModelPlan } from "./openai";
import { buildFacts } from "./facts";
import { evaluatePlan, formulaPlan, traditionalPlan } from "./rule";
import type { Recommendation } from "./types";
import { validatePlan } from "./validate";

export type Planner = (facts: ReturnType<typeof buildFacts>, ruleSummary: string) => Promise<ModelPlan>;

export async function createRecommendation(
  s: AppState,
  now: string,
  planner: Planner | null = aiConfigured() ? planWithOpenAI : null,
): Promise<Recommendation> {
  const facts = buildFacts(s, now);
  const rulePlan = traditionalPlan(facts);
  const formula = formulaPlan(facts);
  const base = {
    id: `REC-${Date.parse(now)}`,
    created_at: now,
    status: "pending" as const,
    facts,
    rule: { plan: rulePlan, metrics: evaluatePlan(facts, rulePlan, s.prices) },
    formula: { plan: formula, metrics: evaluatePlan(facts, formula, s.prices) },
  };

  if (!planner) {
    return { ...base, source: "rule-fallback", ai: null, ai_metrics: null, warnings: [], error: "IA no configurada (falta OPENAI_API_KEY). Se muestra solo la regla tradicional." };
  }
  try {
    const raw = await planner(facts, rulePlan.summary);
    const { plan, warnings } = validatePlan(raw, facts);
    return { ...base, source: "ai", model: modelName(), confidence: raw.confidence, usage: raw.usage, ai: plan, ai_metrics: evaluatePlan(facts, plan, s.prices), warnings };
  } catch (e) {
    return { ...base, source: "rule-fallback", ai: null, ai_metrics: null, warnings: [], error: `La IA no respondió (${(e as Error).message}). Se muestra solo la regla tradicional.` };
  }
}

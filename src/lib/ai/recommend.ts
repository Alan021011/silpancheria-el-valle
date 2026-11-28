// Orchestrates one recommendation: facts -> rule baseline -> Claude -> guardrails -> metrics.
// If the model is unavailable, the admin still gets the rule plan, clearly labeled.
import type { AppState } from "../state/state";
import { aiConfigured, MODEL, planWithClaude, type ModelPlan } from "./claude";
import { buildFacts } from "./facts";
import { evaluatePlan, traditionalPlan } from "./rule";
import type { Recommendation } from "./types";
import { validatePlan } from "./validate";

export type Planner = (facts: ReturnType<typeof buildFacts>, ruleSummary: string) => Promise<ModelPlan>;

export async function createRecommendation(
  s: AppState,
  now: string,
  planner: Planner | null = aiConfigured() ? planWithClaude : null,
): Promise<Recommendation> {
  const facts = buildFacts(s, now);
  const rulePlan = traditionalPlan(facts);
  const base = {
    id: `REC-${Date.parse(now)}`,
    created_at: now,
    status: "pending" as const,
    facts,
    rule: { plan: rulePlan, metrics: evaluatePlan(facts, rulePlan, s.prices) },
  };

  if (!planner) {
    return { ...base, source: "rule-fallback", ai: null, ai_metrics: null, warnings: [], error: "IA no configurada (falta ANTHROPIC_API_KEY). Se muestra solo la regla tradicional." };
  }
  try {
    const raw = await planner(facts, rulePlan.summary);
    const { plan, warnings } = validatePlan(raw, facts);
    return { ...base, source: "claude", model: MODEL, confidence: raw.confidence, ai: plan, ai_metrics: evaluatePlan(facts, plan, s.prices), warnings };
  } catch (e) {
    return { ...base, source: "rule-fallback", ai: null, ai_metrics: null, warnings: [], error: `La IA no respondió (${(e as Error).message}). Se muestra solo la regla tradicional.` };
  }
}

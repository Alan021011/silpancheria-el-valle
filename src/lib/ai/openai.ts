// The only module that calls a language model. It receives precomputed facts
// and returns a structured plan; it never touches stock or costs directly.
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { Facts } from "./types";
import { MAX_RAISE, type RawPlan } from "./validate";

/** Override with OPENAI_MODEL, e.g. "gpt-6-luna" for a cheaper option. */
export const modelName = () => process.env.OPENAI_MODEL || "gpt-6.2-sol";

const PlanSchema = z.object({
  summary: z.string().describe("2-3 frases para el administrador, en español"),
  confidence: z.enum(["alta", "media", "baja"]),
  purchases: z.array(
    z.object({
      supply_id: z.string().describe("ID exacto de los datos, p. ej. INS-01"),
      qty: z.number().describe("Cantidad en la unidad del insumo (g, ml o unid)"),
      when: z.enum(["hoy", "mañana", "esta semana"]),
      reason: z.string().describe("Por qué, citando los números de los datos"),
    }),
  ),
  price_actions: z.array(
    z.object({
      product_id: z.string(),
      action: z.enum(["keep", "raise"]),
      new_price_bs: z.number().nullable().describe("Solo si action es raise; null si keep"),
      reason: z.string(),
    }),
  ),
});

export interface ModelPlan extends RawPlan {
  confidence: "alta" | "media" | "baja";
  usage?: { input_tokens: number; output_tokens: number };
}

const SYSTEM = `Eres el asistente de compras y precios de "Silpanchería El Valle", un restaurante de Cochabamba (Bolivia).
Recibes datos ya calculados por el sistema (stock, mínimos, necesidad prevista de la siguiente jornada, mermas, precios y márgenes).

Reglas:
- Usa SOLO los datos recibidos. No inventes insumos, proveedores, precios ni ventas. Si un dato falta, dilo en el resumen.
- Cantidades en la unidad de cada insumo (g, ml o unid).
- price_change_pct se mide desde el primer precio del historial; latest_change_pct es el último cambio de precio registrado. Al citar una variación, di respecto a cuál de los dos.
- Objetivo de compras: que ningún insumo se agote en la siguiente jornada y que termine la jornada sobre su stock mínimo (stock + compra - necesidad >= mínimo), sin comprar mucho más de eso. Si el precio de un insumo acaba de subir, evita acumular stock de más.
- Precios del menú: puedes proponer subir un plato si su margen cayó claramente frente a su margen base por el alza de un insumo. Subida máxima ${MAX_RAISE * 100}% y en pasos de 0.50 Bs. Considera que los clientes pueden ser sensibles al precio: si la caída es pequeña, mantén el precio y explica.
- Responde en español, claro y corto. Una persona revisará y aprobará tu propuesta.`;

export function aiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function planWithOpenAI(f: Facts, ruleSummary: string): Promise<ModelPlan> {
  const client = new OpenAI({ timeout: 45_000, maxRetries: 1 });
  // Only aggregated business figures are sent: no client or staff data.
  const facts = {
    supplies: f.supplies.map((s) => ({
      ...s,
      need_next_day: Math.round(s.need_next_day),
      waste_per_day: Math.round(s.waste_per_day),
      price_change_pct: Number(s.price_change_pct.toFixed(2)),
      latest_change_pct: Number(s.latest_change_pct.toFixed(2)),
      days_of_cover: s.days_of_cover === null ? null : Number(s.days_of_cover.toFixed(2)),
    })),
    products: f.products.map((p) => ({
      ...p,
      cost_bs: Number(p.cost_bs.toFixed(3)),
      margin_pct: Number(p.margin_pct.toFixed(1)),
      base_margin_pct: Number(p.base_margin_pct.toFixed(1)),
      forecast_next_day: Number(p.forecast_next_day.toFixed(2)),
    })),
    demand_method: f.demand_method,
    days_observed: f.days_observed,
    sales_today_bs: f.sales_today_bs,
  };

  const response = await client.responses.parse({
    model: modelName(),
    store: false,
    reasoning: { effort: "low" },
    max_output_tokens: 8000,
    instructions: SYSTEM,
    input: `Datos del negocio (JSON):\n${JSON.stringify(facts)}\n\nRegla tradicional del restaurante, para comparar: ${ruleSummary}\n\nPropón el plan de compras para la siguiente jornada y los ajustes de precio del menú.`,
    text: { format: zodTextFormat(PlanSchema, "purchase_plan") },
  });

  if (response.status === "incomplete") throw new Error("Respuesta del modelo incompleta");
  // Null when the model refuses or the output does not match the schema.
  if (!response.output_parsed) throw new Error("El modelo no devolvió un plan válido");
  const u = response.usage;
  return { ...response.output_parsed, usage: u ? { input_tokens: u.input_tokens, output_tokens: u.output_tokens } : undefined };
}

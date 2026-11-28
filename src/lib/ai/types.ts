// Shapes shared by the traditional rule, the AI planner and the admin UI.
import type { Unit } from "../domain/types";

export type When = "hoy" | "mañana" | "esta semana";

export interface PurchaseLine {
  supply_id: string;
  qty: number;
  unit: Unit;
  supplier_id: string;
  when: When;
  /** Recomputed by code from current prices; never taken from the model. */
  est_cost_bs: number;
  reason: string;
}

export interface PriceAction {
  product_id: string;
  action: "keep" | "raise";
  new_price_bs: number | null;
  reason: string;
}

export interface Plan {
  purchases: PurchaseLine[];
  price_actions: PriceAction[];
  summary: string;
}

export interface SupplyFacts {
  supply_id: string;
  name: string;
  unit: Unit;
  supplier_id: string;
  stock: number;
  min_stock: number;
  initial_stock: number;
  unit_price_bs: number;
  /** Change from the first recorded price to the current one, in %. */
  price_change_pct: number;
  /** Change made by the latest price update in the app, in % (0 if none). */
  latest_change_pct: number;
  used_today: number;
  waste_per_day: number;
  /** Forecast use for the next service day, including average waste. */
  need_next_day: number;
  days_of_cover: number | null;
}

export interface ProductFacts {
  product_id: string;
  name: string;
  price_bs: number;
  base_cost_bs: number;
  cost_bs: number;
  base_margin_pct: number;
  margin_pct: number;
  forecast_next_day: number;
}

export interface Facts {
  generated_at: string;
  demand_method: string;
  days_observed: string[];
  takeaway_dish_share: number;
  sales_today_bs: number;
  supplies: SupplyFacts[];
  products: ProductFacts[];
}

export interface PlanMetrics {
  purchase_cost_bs: number;
  /** Supplies that would run out during the next day. */
  stockouts: string[];
  /** Supplies that would end the next day below their minimum. */
  below_min_after: string[];
  /** Value bought beyond next-day need + minimum stock. */
  overstock_bs: number;
  /** Average margin of the three dishes after the plan's price actions. */
  avg_dish_margin_pct: number;
}

export type RecommendationSource = "ai" | "rule-fallback";

export interface Recommendation {
  id: string;
  created_at: string;
  status: "pending" | "approved" | "rejected";
  reviewed_at?: string;
  source: RecommendationSource;
  model?: string;
  /** Tokens billed for this recommendation, as reported by the API. */
  usage?: { input_tokens: number; output_tokens: number };
  error?: string;
  confidence?: "alta" | "media" | "baja";
  facts: Facts;
  rule: { plan: Plan; metrics: PlanMetrics };
  /** Forecast formula without AI. Missing in recommendations saved before it existed. */
  formula?: { plan: Plan; metrics: PlanMetrics };
  ai: Plan | null;
  ai_metrics: PlanMetrics | null;
  /** Problems found when validating the model output (items dropped or fixed). */
  warnings: string[];
}

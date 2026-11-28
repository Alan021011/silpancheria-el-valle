// Admin transitions and the action log.
import type { Recommendation } from "../ai/types";
import { DomainError, type AppState, type AuditEntry } from "./model";

const MAX_AUDIT = 500;

export function addAudit(s: AppState, entry: AuditEntry): AppState {
  return { ...s, version: s.version + 1, audit: [...s.audit, entry].slice(-MAX_AUDIT) };
}

export function updateSupplyPrice(s: AppState, supplyId: string, unitPrice: number, now: string): AppState {
  if (!(supplyId in s.prices)) throw new DomainError("Insumo desconocido");
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new DomainError("Precio inválido");
  // Repeating a price would erase the "previous cost" comparison.
  if (Math.abs(s.prices[supplyId] - unitPrice) < 1e-9) throw new DomainError("El precio nuevo es igual al vigente");
  return {
    ...s,
    version: s.version + 1,
    prices: { ...s.prices, [supplyId]: unitPrice },
    priceLog: [...s.priceLog, { supply_id: supplyId, from_bs: s.prices[supplyId], to_bs: unitPrice, at: now }],
  };
}

export function addRecommendation(s: AppState, rec: Recommendation): AppState {
  return { ...s, version: s.version + 1, recommendations: [rec, ...s.recommendations] };
}

/**
 * Human-in-the-loop review. Approving applies the AI's menu price changes;
 * purchases stay as a list for the admin to place with the supplier.
 */
export function reviewRecommendation(
  s: AppState,
  id: string,
  decision: "approved" | "rejected",
  now: string,
  note = "",
): AppState {
  const rec = s.recommendations.find((r) => r.id === id);
  if (!rec) throw new DomainError("Recomendación no encontrada");
  if (rec.status !== "pending") throw new DomainError("La recomendación ya fue revisada");
  let menuPrices = s.menuPrices;
  let menuPriceLog = s.menuPriceLog;
  if (decision === "approved") {
    for (const pa of rec.ai?.price_actions ?? []) {
      if (pa.action !== "raise" || pa.new_price_bs === null) continue;
      menuPriceLog = [
        ...menuPriceLog,
        { product_id: pa.product_id, from_bs: menuPrices[pa.product_id], to_bs: pa.new_price_bs, at: now, recommendation_id: id },
      ];
      menuPrices = { ...menuPrices, [pa.product_id]: pa.new_price_bs };
    }
  }
  return {
    ...s,
    version: s.version + 1,
    menuPrices,
    menuPriceLog,
    recommendations: s.recommendations.map((r) =>
      r.id === id ? { ...r, status: decision, reviewed_at: now, note: note.trim().slice(0, 500) || undefined } : r,
    ),
  };
}

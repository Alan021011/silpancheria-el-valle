# Silpanchería El Valle: Smart Restaurant Management

Hackathon Cochabamba 2026 prototype, built during the event.

## Problem
Many local restaurants in Cochabamba track orders, inventory and costs by hand or in scattered sheets. Owners do not know the real cost of each dish when supply prices change, run out of stock at peak hours, and cannot see daily waste.

## Solution
One flow from order to cost, across four screens that stay in sync:

| Screen | Route | What it does |
|---|---|---|
| Waiter / Cashier | `/mesero` | Takes dine-in or takeaway orders from the official menu and shows the total. |
| Kitchen | `/cocina` | Shows only dishes; tickets move Pending → In progress → Ready. |
| Bar | `/barra` | Shows only drinks, with the same flow. |
| Admin | `/admin` | Sales, stock alerts, cost and margin after supplier price changes, and AI recommendations to approve or reject. |

The UI is in **Spanish and English** (toggle in the header).

## Target users
Waiters, cashiers, kitchen and bar staff, and the owner/administrator of a small traditional restaurant in Cochabamba.

## Architecture
```
src/lib/domain/   Deterministic engine (no AI): routing, inventory deduction, cost, margin, alerts
src/lib/state/    App state + pure transitions; Store interface (in-memory today)
src/lib/ai/       Facts builder, traditional rule, Claude planner, guardrails, metrics
src/app/api/      Route handlers (state, orders, prices, recommendations, reset)
src/app/*         Screens (waiter, kitchen, bar, admin)
data/             Official challenge dataset (JSON) + live-demo case with expected results
```

**Which modules use AI and which do not:**

| Module | AI? | Why |
|---|---|---|
| Inventory deduction, cost and margin | No | The brief requires deterministic rules; the results must be exact and reproducible. |
| Demand baseline, waste rate, price trend | No | Simple statistics computed by code, so the model never makes up numbers. |
| Traditional rule (restock to initial stock when below minimum, keep prices) | No | Baseline that the AI is compared against. |
| Purchase plan and menu price suggestions | **Yes (Claude Opus 5.5)** | Weighs several signals at once (forecast need, minimum stock, recent price rise, margin drop, price sensitivity) and explains its reasons in plain language. |
| Guardrails on AI output | No | Code drops invented supplies or products, recomputes costs from catalog prices, rounds quantities and caps price increases at +20% in 0.50 Bs steps. |
| Final decision | Human | The admin approves or rejects; only approved price changes are applied. |

If the model is not configured or fails, the admin still gets the traditional-rule plan, clearly labeled.

## Tech stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Vitest · Anthropic TypeScript SDK (Claude Opus 5.5 with structured output).

## Install and run
Requires Node.js 22+.

```bash
npm install
cp .env.example .env.local   # then set ANTHROPIC_API_KEY (optional: without it the AI falls back to the rule)
npm run dev                   # http://localhost:3000
npm test                      # engine, state and AI guardrail tests
```

## Live demo script (official case)
1. Open `/admin` and press **Reiniciar datos** (reset to the official initial data).
2. Press **Caso: carne a 56 Bs/kg**. The costs and margins of the three dishes update: 12.52 / 17.00 / 10.43 Bs, with margins of 55.3% / 51.4% / 52.6%.
3. In `/mesero`, enter orders #101, #102 and #103, or press **Cargar los 3 pedidos del caso** in admin.
4. `/cocina` shows only the dishes and `/barra` only the drinks. Move the tickets forward.
5. In `/admin`: beef is at 440 g and orange at 500 g (both alerts), 8 containers were used, and sales total 504 Bs.
6. Press **Generar recomendación**. Compare the traditional rule with the AI proposal on the same metrics, then approve or reject.

All expected values are checked in `src/lib/domain/engine.test.ts` against `data/caso_practico.json`.

## AI evaluation (same case, same metrics)
Each plan is scored by `evaluatePlan` (`src/lib/ai/rule.ts`) against the next-day forecast. The metrics are: supplies that run out, supplies below minimum at the next close, purchase cost, overbuying, and average dish margin.

On the official case, the traditional rule leaves **3 supplies below minimum** after the next service day: beef, orange and potato. Potato is not flagged by the rule because it is still above minimum today. The tests in `src/lib/ai/ai.test.ts` cover:
- the rule's gap;
- the guardrails (invented IDs, bad quantities, price caps, costs recomputed);
- the fallbacks when the AI is missing or fails;
- that a forecast-aware plan closes the gap.

## Data
All data in [`data/`](data/) is the **official challenge dataset** provided by the organizers. It is synthetic business data with no personal data. See [`data/README.md`](data/README.md) for how ambiguities in the brief were interpreted.

## Known limits
- State is in memory: one server process, reset on restart. For multi-device deploys a Supabase store can implement the same `Store` interface (`src/lib/state/store.ts`).
- The demand baseline uses only two observed days, so it is a stated assumption, not a validated forecast.

## AI usage declaration
See [`AI_USAGE.md`](AI_USAGE.md).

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
| Traditional rule (when below minimum, buy up to the minimum; keep prices) | No | Baseline that the AI is compared against. |
| Purchase plan and menu price suggestions | **Yes (Claude Opus 5.5)** | Weighs several signals at once (forecast need, minimum stock, recent price rise, margin drop, price sensitivity) and explains its reasons in plain language. |
| Guardrails on AI output | No | Code drops invented supplies or products, recomputes costs from catalog prices, rounds quantities and caps price increases at +20% in 0.50 Bs steps. |
| Final decision | Human | The admin approves or rejects with a note. The decision is only recorded: stock and prices do not change. |

If the model is not configured or fails, the admin still gets the traditional-rule plan, clearly labeled.

## Tech stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Vitest · Anthropic TypeScript SDK (Claude Opus 5.5 with structured output).

## Install and run
Requires Node.js 22+.

```bash
npm install
npm run setup:users          # creates .env.local with the admin and cook users (random passwords)
# optional: set ANTHROPIC_API_KEY in .env.local (without it the AI falls back to the rule)
npm run dev                   # http://localhost:3000
npm test                      # engine, state and AI guardrail tests
```

## Sign in

| User | Pages | Actions |
|---|---|---|
| Admin (`ADMIN_EMAIL`) | `/admin`, `/cocina`, `/barra`, `/mesero` | Everything: prices, reset, AI review, tickets |
| Cook (`COOK_EMAIL`) | `/cocina`, `/barra`, `/mesero` | Move tickets forward |

Emails and passwords are in `.env.local` (never committed). `/mesero` needs no login in this version, so anyone who can reach the app can place orders.

## Supabase (optional, persistent and multi-device)

1. In the SQL Editor run `supabase/sql/01_nucleo.sql` once, then `supabase/tests/escenario_demo.sql` (it must return `ESCENARIO OK`; it rolls back).
2. In Authentication > Users create `admin@elvalle.test` and `cocina@elvalle.test`, then run `supabase/sql/02_usuarios.sql`.
3. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` and restart. The service role key is server-only.

Screens refresh by polling once per second (Supabase Realtime is not used by the web app yet).

## Live demo script (official case)
1. Sign in as admin, open `/admin` and press **Reiniciar datos** (reset to the official initial data).
2. Press **Caso: carne a 56 Bs/kg**. The costs and margins of the three dishes update: 12.52 / 17.00 / 10.43 Bs, with margins of 55.3% / 51.4% / 52.6%.
3. In `/mesero`, enter orders #101, #102 and #103, or press **Cargar los 3 pedidos del caso** in admin.
4. `/cocina` shows only the dishes and `/barra` only the drinks. Move the tickets forward.
5. In `/admin`: beef is at 440 g and orange at 500 g (both alerts), 8 containers were used, and sales total 504 Bs.
6. Press **Generar recomendación**. Compare the traditional rule with the AI proposal on the same metrics, then approve or reject.

All expected values are checked in `src/lib/domain/engine.test.ts` against `data/caso_practico.json`.

## AI evaluation (same case, same metrics)
Each plan is scored by `evaluatePlan` (`src/lib/ai/rule.ts`) against the next-day forecast. The metrics are: supplies that run out, supplies below minimum at the next close, purchase cost, overbuying, and average dish margin.

On the official case, with the estimated demand, the traditional rule lets **beef and orange run out** during the next service day and leaves **3 supplies below minimum**: beef, orange and potato. Potato is not flagged by the rule because it is still above minimum today. The tests in `src/lib/ai/ai.test.ts` cover:
- the rule's gap;
- the guardrails (invented IDs, bad quantities, price caps, costs recomputed);
- the fallbacks when the AI is missing or fails;
- that a forecast-aware plan closes the gap.

## Data
All data in [`data/`](data/) is the **official challenge dataset** provided by the organizers. It is synthetic business data with no personal data. See [`data/README.md`](data/README.md) for how ambiguities in the brief were interpreted.

## Known limits
- Without Supabase, state is in memory: one server process, reset on restart. The Supabase store has not yet been tested against a real project.
- The demand baseline uses only two observed days, so it is a stated assumption, not a validated forecast.

## AI usage declaration
See [`AI_USAGE.md`](AI_USAGE.md).

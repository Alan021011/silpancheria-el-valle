# Silpanchería El Valle: Smart Restaurant Management

Hackathon Cochabamba 2026 prototype, built during the event.

## Problem
Many local restaurants in Cochabamba track orders, inventory and costs by hand or in scattered sheets. Owners do not know the real cost of each dish when supply prices change, run out of stock at peak hours, and cannot see daily waste.

## Solution
One flow from the client's phone to the real cost of each dish.

| Screen | Route | What it does |
|---|---|---|
| **Client** (public) | `/m/<table>` | Digital menu opened from a QR or NFC card: table and waiter, live availability, order, tracking timeline, call the waiter, running total. No app to install, no sign-up. |
| Waiter / Cashier | `/mesero` | Inbox (orders to confirm, calls, tickets ready to serve), table visits with QR codes, and manual order taking. |
| Kitchen | `/cocina` | Only dishes: Pending → In progress → Ready. |
| Bar | `/barra` | Only drinks, same flow. |
| Admin | `/admin` | Sales, stock alerts, cost and margin after supplier price changes, and AI recommendations to approve or reject. |

All screens are in **Spanish and English** (toggle in the header).

### Order lifecycle
```
Client sends ──> waiter confirms ──> kitchen / bar prepare ──> ready ──> waiter on the way ──> delivered
                 └─ or rejects with a reason (stock untouched)
Waiter-taken orders start already confirmed.
```
- Stock is deducted **at confirmation**, after checking it again. Rejected or cancelled orders never touch it.
- Dishes and drinks are tracked separately, because drinks usually leave first.
- The client can cancel only before confirmation.
- **Live availability:** the menu shows how many units the stock can still cover. After the official test case it shows 1 juice and, from the shared beef, 3 classic silpanchos, 2 special or 4 trancapechos.

### Table access
- The waiter opens a visit, which creates a 4-digit code.
- The waiter's QR carries that code and lets the client straight in. A fixed NFC card or printed QR points to `/m/<table>` and asks for the code.
- Access stops when the visit is closed, so a photo of the card cannot be used later from home. A table cannot close with unconfirmed or undelivered orders.
- After 8 wrong codes the table locks until the waiter issues a new one.
- The client API returns only that visit and the public menu: no costs, stock levels, other tables or recommendations.

## Target users
Diners, waiters, cashiers, kitchen and bar staff, and the owner/administrator of a small traditional restaurant in Cochabamba.

## Architecture
```
src/lib/domain/   Deterministic engine (no AI): routing, deduction, cost, margin, alerts, availability
src/lib/state/    App state + pure transitions, restricted client view; Store interface (in-memory today)
src/lib/ai/       Facts builder, traditional rule, OpenAI planner, guardrails, metrics
src/app/api/      Route handlers (client/*, orders, tables, calls, prices, recommendations, state)
src/app/(staff)/  Staff screens
src/app/m/        Client digital menu
src/proxy.ts      Optional staff PIN
data/             Official challenge dataset (JSON) + live-demo case with expected results
```

**Which modules use AI and which do not:**

| Module | AI? | Why |
|---|---|---|
| Inventory deduction, cost, margin, availability | No | The brief requires deterministic rules; results must be exact and reproducible. |
| Demand baseline, waste rate, price trend | No | Simple statistics computed by code, so the model never makes up numbers. |
| Traditional rule (restock to initial stock when below minimum, keep prices) | No | Baseline the AI is compared against. |
| Purchase plan and menu price suggestions | **Yes (OpenAI, `gpt-6.2-sol` by default)** | Weighs several signals at once (forecast need, minimum stock, recent price rise, margin drop, price sensitivity) and explains why in plain language. |
| Guardrails on AI output | No | Code drops invented supplies or products, recomputes costs from catalog prices, rounds quantities and caps price increases at +20% in 0.50 Bs steps. |
| Final decision | Human | The admin approves or rejects; only approved price changes are applied. |

If the model is not configured or fails, the admin still gets the traditional-rule plan, clearly labeled.

## Tech stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Vitest · OpenAI TypeScript SDK (Responses API with structured output) · `qrcode`.

## Install and run
Requires Node.js 22+.

```bash
npm install
cp .env.example .env.local   # set OPENAI_API_KEY (optional: without it the AI falls back to the rule)
npm run dev                   # http://localhost:3000
npm test
```

### Using real phones on the same Wi-Fi
1. Set `STAFF_PIN` in `.env.local`, so a client's phone cannot open the staff screens.
2. Run `npm run build`, then `npm start`.
3. Open the staff screens through the laptop's network address, for example `http://192.168.1.20:3000/mesero`. The QR codes use the address you opened.
4. Allow Node.js through the firewall if asked. Some public Wi-Fi networks block device-to-device traffic; a phone hotspot is an alternative.

**NFC cards:** write the URL `http://<address>/m/<table>` to the tag as a URL (NDEF) record. Phones that support it open it in the browser.

## Live demo script (official case)
1. `/admin`: **Reiniciar datos**.
2. `/admin`: **Caso: carne a 56 Bs/kg**. Costs become 12.52 / 17.00 / 10.43 Bs and margins 55.3% / 51.4% / 52.6%.
3. Enter orders #101, #102 and #103 from `/mesero` → **Tomar pedido**, or press **Cargar los 3 pedidos del caso** in `/admin`.
4. `/cocina` shows only dishes and `/barra` only drinks. Move the tickets forward.
5. `/admin`: beef at 440 g and orange at 500 g (both alerts), 8 containers used, sales 504 Bs.
6. `/admin`: **Generar recomendación**. Compare the rule and the AI on the same metrics, then approve or reject.
7. Client flow: `/mesero` → **Mesas** → open a table → **Ver QR**. The phone shows the menu with the live availability from step 5.

Expected values are checked in `src/lib/domain/engine.test.ts` against `data/caso_practico.json`.

## AI evaluation (same case, same metrics)
`evaluatePlan` (`src/lib/ai/rule.ts`) scores each plan against the next-day forecast: supplies that run out, supplies below minimum at the next close, purchase cost, overbuying and average dish margin.

On the official case, the traditional rule leaves **3 supplies below minimum** after the next service day: beef, orange and potato. The rule misses potato because it is still above minimum today. `src/lib/ai/ai.test.ts` covers that gap, the guardrails, the fallbacks, and that a forecast-aware plan closes the gap. Those tests use a stand-in planner.

**Live model results** (5 runs, with limits): [`docs/evidence/ai-evaluation.md`](docs/evidence/ai-evaluation.md). In short, the AI beats the traditional rule, but its purchase quantities equal a simple forecast formula, and its price suggestions vary between runs.

## Data
[`data/`](data/) holds the **official challenge dataset** from the organizers (synthetic business data, no personal data). See [`data/README.md`](data/README.md) for how ambiguities were interpreted.

**Extra synthetic demo data:** the dataset has no waiters or tables. The waiter names and tables 1–6 in `src/lib/domain/staff.ts` are fictitious.

## Known limits
- State is in memory: one server process, reset on restart. It does not work on serverless hosting with several instances; a database store can implement the same `Store` interface (`src/lib/state/store.ts`).
- The staff PIN is a single shared PIN, meant for a prototype, not per-user accounts.
- The demand baseline uses only the observed days (two in the official data), so it is a stated assumption, not a validated forecast.
- Payment is handled by the waiter, outside the app.

## AI usage declaration
See [`AI_USAGE.md`](AI_USAGE.md).

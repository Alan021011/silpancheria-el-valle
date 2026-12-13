# Silpanchería El Valle: Smart Restaurant Management

Hackathon Cochabamba 2026 prototype, built during the event.

## Problem
Many local restaurants in Cochabamba track orders, inventory and costs by hand or in scattered sheets. Owners do not know the real cost of each dish when supply prices change, run out of stock at peak hours, and cannot see daily waste.

## Solution
One flow from the client's phone to the real cost of each dish.

| Screen | Route | What it does |
|---|---|---|
| **Client** (public) | `/m/<table>` | Digital menu from a QR or NFC card: table and waiter, a dish carousel or a quick list, live availability, soda brand choice, order with a kitchen note, tracking timeline, call the waiter (help or bill, with payment choice), bill and receipt. No app to install, no sign-up. |
| Waiter / Cashier | `/mesero` | Phone-first app (designed with Google Stitch): only their assigned tables; approve, check at the table, edit or reject orders; take orders by voice; serve; charge and close accounts. |
| Kitchen | `/cocina` | Only dishes: Pending → In progress → Ready. |
| Bar | `/barra` | Only drinks, same flow. |
| Admin | `/admin` | Seven tabs. **Overview:** sales, stock alerts, logged waste in money and what a supplier price change does to each dish. **AI recommendation:** traditional rule, forecast formula and AI side by side, to approve or reject. **Inventory and waste:** record purchases received and new waste; a purchase price that differs from the current one updates costs and margins. **Cash and tables:** unpaid orders (the owner can void one), table assignment and action log. **Times:** who is waiting right now and, by date, how long the kitchen and bar take to prepare and each waiter takes to approve, answer a call, pick up and serve. Kitchen, bar and waiter screens show a running timer that turns red past the owner's limit. **Day close and backup:** sales, payments, sales minus ingredients, supplies used, purchases, waste and voided orders for any date, printable; download or restore all the data. **Settings:** restaurant name, number of tables, waiter names, sale prices with each dish's ingredient cost and margin, and the restaurant's own dish photos. |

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
- The waiter opens a visit, which creates a 4-digit code. Taking an order on a closed table opens it, so every dine-in order belongs to an account.
- The waiter's QR carries that code and lets the client straight in. A fixed NFC card or printed QR points to `/m/<table>` and asks for the code.
- **New code** keeps phones already inside; **Disconnect** signs every phone out. Rejecting a suspicious order can disconnect in the same step.
- Access stops when the visit is paid or closed. A paid visit keeps read-only access to its own receipt.
- After 8 wrong codes the table locks until the waiter issues a new one.
- The client API returns only that visit and the public menu: no costs, stock levels, other tables or recommendations.
- The diner's, waiter's, kitchen's and bar's JavaScript carries no cost data either. Screens import the public menu (`src/lib/domain/menu.ts`), and `src/lib/client-bundle.test.ts` fails if any of them reaches the catalog or the data files. An earlier build did leak product and supply costs this way. This protects the app's own pages, not the figures themselves: the official dataset is in this public repository, and the admin screen uses it in the browser.

### Soda brands
The official menu has one soda. Diners and waiters pick Coca-Cola, Fanta or Pepsi, and the bar ticket shows how many of each. All brands share the official price and the same stock, so the app cannot mark a single brand as sold out.

### Billing
- One account per table visit, merging all its orders. It can be charged only when nothing is pending or undelivered.
- Takeaway orders are charged when taken (one container per dish is deducted).
- Cash (with change), QR (the waiter must confirm the money arrived in the bank app), card (on the restaurant's terminal), or a split across several methods that must add up exactly.
- The app **records** payments only: it moves no money and stores no card data. The summary is not a tax invoice.

### Staff access
- One PIN per person (`ADMIN_PIN`, `KITCHEN_PIN`, `WAITER_PINS`) with a signed session cookie.
- A waiter reaches only the waiter app and their assigned tables; the kitchen only its boards; permissions are enforced on the server.
- The admin assigns tables; reassigning an open table moves its account too. Staff actions are logged.
- With no PIN configured the app runs in **open demo mode**, for the developer's own machine only.

## Target users
Diners, waiters, cashiers, kitchen and bar staff, and the owner/administrator of a small traditional restaurant in Cochabamba.

## Architecture
```
src/lib/domain/   Deterministic engine (no AI): routing, deduction, cost, margin, alerts, availability; public menu
src/components/ui/  Dish orbit carousel (adapted third-party component)
src/lib/state/    Pure transitions (tables, orders, billing, admin), client view, file store
src/lib/auth/     Roles, permissions, per-role view of the state, PIN sessions
src/lib/ai/       Facts builder, traditional rule, OpenAI planner, guardrails, metrics
src/app/api/      Route handlers (client/*, orders, tables, calls, bills, assignments, ...)
src/app/(staff)/  Kitchen, bar and admin screens
src/app/mesero/   Waiter app (components in src/components/waiter/)
src/app/m/        Client digital menu
src/proxy.ts      Role-based route guard
data/             Official challenge dataset (JSON) + live-demo case with expected results
```

**Which modules use AI and which do not:**

| Module | AI? | Why |
|---|---|---|
| Inventory deduction, cost, margin, availability, waste in money, price impact | No | The brief requires deterministic rules; results must be exact and reproducible. |
| Demand baseline, waste rate, price trend | No | Simple statistics computed by code, so the model never makes up numbers. |
| Traditional rule (restock to initial stock when below minimum, keep prices) | No | Baseline the AI is compared against. |
| Forecast formula (buy forecast need + minimum − stock, keep prices) | No | Second baseline, shown on screen so the AI's real contribution is visible. |
| Purchase plan and menu price suggestions | **Yes (OpenAI, `gpt-6.2-sol` by default)** | Weighs several signals at once (forecast need, minimum stock, recent price rise, margin drop, price sensitivity) and explains why in plain language. |
| Guardrails on AI output | No | Code drops invented supplies or products, recomputes costs from catalog prices, rounds quantities and caps price increases at +20% in 0.50 Bs steps. |
| Final decision | Human | The admin approves or rejects; only approved price changes are applied. |

If the model is not configured or fails, the admin still gets the traditional-rule plan, clearly labeled.

## Tech stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Vitest · OpenAI TypeScript SDK (Responses API with structured output) · GSAP · `qrcode` · `lucide-react` · `geist` (fonts bundled, so builds work offline). The waiter screens were designed with Google Stitch and rebuilt in React.

## Menu pictures
The menu shows the restaurant's own photo of a dish when it uploaded one under Admin → Settings (on a phone it can be taken on the spot); those are reduced in the browser and kept in `.data/photos/`. Otherwise it looks for a reference photo in `public/productos/` and falls back to the team's own drawing in `public/ilustraciones/`. **Reference photos are not in this repository** because we have not confirmed the right to publish them, so a fresh clone shows the drawings. File names are listed in [`public/productos/README.md`](public/productos/README.md). Pictures that are not the restaurant's own are labeled as reference.

## Third-party code and licenses
| What | Where | Note |
|---|---|---|
| Dish orbit carousel | `src/components/ui/` | **Not written by the team.** Adapted during the event from [Food Menu Scroll Carousel](https://21st.dev/@kedhareswer/components/dish-orbit-carousel) by **Kedhareswer Naidu** (@kedhareswer), listed there under the **MIT License** ([notice](src/components/ui/LICENSE-dish-orbit-carousel.txt)). Kept: orbit swap, two-weight title and color arc. Removed: scroll pinning, ratings, likes, chef names, embedded font and demo photos. Rebuilt for phones. |
| GSAP 3.15 | animation library | Free under GreenSock's [Standard "no charge" license](https://gsap.com/standard-license), which is not an open-source license. |

Other dependencies are listed in `package.json`.

## Install and run
Requires Node.js 22+.

```bash
npm install
cp .env.example .env.local   # set OPENAI_API_KEY (optional: without it the AI falls back to the rule)
npm run dev                   # http://localhost:3000
npm test
```

### Using real phones on the same Wi-Fi
1. Set `ADMIN_PIN`, `KITCHEN_PIN`, `WAITER_PINS` (and ideally `AUTH_SECRET`) in `.env.local`, so a client's phone cannot open the staff screens.
2. Run `npm run build`, then `npm start`.
3. Open the staff screens through the laptop's network address, for example `http://192.168.1.20:3000/mesero`. The QR codes use the address you opened.
4. Allow Node.js through the firewall if asked. Some public Wi-Fi networks block device-to-device traffic; a phone hotspot is an alternative.

**NFC cards:** write the URL `http://<address>/m/<table>` to the tag as a URL (NDEF) record. Phones that support it open it in the browser.

## Live demo script (official case)
1. `/admin` → **Resumen**: **Reiniciar datos** (asks for confirmation).
2. **Caso: carne a 56 Bs/kg**. Costs become 12.52 / 17.00 / 10.43 Bs and margins 55.3% / 51.4% / 52.6%, with a price-impact notice. After the three orders it also shows that what was sold costs 16.48 Bs more.
3. Enter orders #101, #102 and #103 from `/mesero` → **Tomar pedido**, or press **Cargar los 3 pedidos del caso** in `/admin`.
4. `/cocina` shows only dishes and `/barra` only drinks. Move the tickets forward.
5. `/admin`: beef at 440 g and orange at 500 g (both alerts), 8 containers used, sales 504 Bs.
6. `/admin` → **Recomendación IA**: **Generar recomendación**. Compare the rule, the forecast formula and the AI on the same metrics, then approve or reject. **Inventario y mermas** shows the waste log valued in Bs.
7. Client flow: `/mesero` (Carlos) → **Mis mesas** → open table 5 → **Ver QR**. The phone shows the menu with the live availability from step 5. Order, approve in **Atención**, prepare in `/cocina` or `/barra`, serve, then **Cobrar**.

**Cargar los 3 pedidos del caso** opens tables 1 and 3 automatically.

Expected values are checked in `src/lib/domain/engine.test.ts` against `data/caso_practico.json`.

## AI evaluation (same case, same metrics)
`evaluatePlan` (`src/lib/ai/rule.ts`) scores each plan against the next-day forecast: supplies that run out, supplies below minimum at the next close, purchase cost, overbuying and average dish margin.

On the official case, the traditional rule leaves **3 supplies below minimum** after the next service day: beef, orange and potato. The rule misses potato because it is still above minimum today. `src/lib/ai/ai.test.ts` covers that gap, the guardrails, the fallbacks, and that a forecast-aware plan closes the gap. Those tests use a stand-in planner.

**Live model results** (5 runs, with limits): [`docs/evidence/ai-evaluation.md`](docs/evidence/ai-evaluation.md). In short, the AI beats the traditional rule, but its purchase quantities equal a simple forecast formula, and its price suggestions vary between runs.

## Data
[`data/`](data/) holds the **official challenge dataset** from the organizers (synthetic business data, no personal data). See [`data/README.md`](data/README.md) for how ambiguities were interpreted.

**Extra synthetic demo data:** the dataset has no waiters or tables. The starting waiter names and six tables are fictitious; the owner changes them under Settings.

## Known limits
- Data is saved to a local JSON file (`.data/state.json`), with automatic copies in `.data/backups/` on the same disk (the last 30 days, and the last 10 taken before a reset or restore). Keep a downloaded backup somewhere else. It runs as one server process. It does not suit serverless hosting with several instances; a database store can implement the same `Store` interface.
- PINs are set in the environment: there is no PIN management screen. After five wrong PINs that person's sign-in waits a minute.
- Settings cannot add waiters beyond the three with PINs, nor change dishes, supplies or recipes.
- Menu photos are not part of the backup file.
- Times are measured between button presses, so a late press counts as a longer wait. Orders from before this feature have no times.
- The waiter's phone rings for a new order to approve, a call, a plate ready or a voided order; the kitchen and bar screens ring for a new or voided ticket. Only while the page is open, and after one tap on it (browsers block sound until then). There are no push notifications.
- Only the owner can void an approved, unpaid order, choosing whether the ingredients return to inventory or count as waste. Kitchen, bar and the order's waiter are told on their screens.
- Purchases and waste are typed in by the admin. A wrong entry is not edited: it is undone (stock and, for a purchase, the price change go back) and typed again. A purchase that was already partly used cannot be undone. The waste report values every loss at today's supply price.
- The AI's explanation, the guardrail warnings and the action log are in Spanish even with the interface in English.
- Soda brands share one stock figure.
- The menu animation was checked in a desktop browser at phone size, not yet on a physical phone.
- The demand baseline uses only the observed days (two in the official data), so it is a stated assumption, not a validated forecast.

## AI usage declaration
See [`AI_USAGE.md`](AI_USAGE.md).

## Prompts, configuration and resources
See [`docs/prompts.md`](docs/prompts.md): the product's AI instructions and settings, the Google Stitch prompts and the other resources used.

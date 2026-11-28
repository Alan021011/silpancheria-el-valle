# AI Usage Declaration

_Kept up to date during the event._

## 1. AI tools used
| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | Transcribing the official dataset into JSON, checking the expected results of the test case, feedback on the product flow, writing code and tests, drafting documentation, adapting a third-party carousel component to the diner's menu and drawing the placeholder SVG illustrations. Claude was also used to draft the presentation. |
| Google Stitch | UI design of the waiter screens from text prompts: service inbox, my tables, new order and charge. The layouts were rebuilt by hand in React. |
| OpenAI API (`gpt-6.2-sol` by default) | Inside the product: purchase and menu-price recommendations for the admin. |

Prompts and settings: [`docs/prompts.md`](docs/prompts.md).

## 2. What the team decided, designed or built directly
- The client-first flow: a digital menu from a QR or NFC card, with table and waiter on screen, a call-waiter button, and an order timeline with waiter approval.
- Approving the improvements discussed on that flow: table codes, stock deducted at confirmation, separate tracking for dishes and drinks, and live sold-out status.
- Using the web instead of a native app, so diners install nothing.
- Using the OpenAI API for the product's AI.
- The AI tasks (smart purchasing + price impact), because they match the live-demo case.
- The split between deterministic modules and the AI module (see README.md).
- The waiter flow: tables assigned by the admin, approving or rejecting digital orders (checking odd ones at the table), taking orders the traditional way, alerts from tables and kitchen, and charging after serving while recording the payment method.
- Designing the waiter screens with Google Stitch.
- Supplying a third-party carousel component for the diner's menu and the product photos, with the three soda brands. The component is not the team's own work: it is Kedhareswer Naidu's "Food Menu Scroll Carousel" from 21st.dev, MIT License (see README, "Third-party code and licenses"). The photos stay out of the repository until their rights are confirmed.

## 3. AI inside the product
- **Input:** facts computed by code from the official data: stock, minimums, forecast need for the next day, waste per day, price trend and margins. Only aggregated business figures are sent, with no diner or staff data, and response storage is turned off (`store: false`).
- **Output:** a JSON plan (Zod schema) with purchases, price actions, a summary and a confidence level. Token usage is recorded with each recommendation.
- **Guardrails:**
  - Supplies and products that do not exist are dropped.
  - Suppliers and costs always come from the catalog.
  - Quantities are rounded.
  - Price increases are capped at +20% in 0.50 Bs steps.
  - A warning appears if the AI skips a supply that is below minimum.
- **Human in the loop:** the admin approves or rejects. Only approved price changes are applied; purchases stay as a list.
- **Fallback:** without an API key, or if the model fails or refuses, the traditional-rule plan is shown with a clear notice.

## 4. Risks identified and mitigations
| Risk | Mitigation |
|---|---|
| The model invents supplies, suppliers or prices | Facts are passed in; the validator drops unknown IDs and recomputes costs from the catalog. |
| Extreme price suggestions | Hard cap of +20% per step in 0.50 Bs increments, plus human approval. |
| The model is unavailable during the demo | Rule-based fallback, labeled in the UI. |
| A forecast that looks more certain than it is | The forecast method and observed days are shown under "Supuestos" (assumptions). |
| AI-generated code with hidden errors | Automated tests, including every expected value of the official case and the access rules. One such error was found during the event: AI-written screens shipped product and supply costs to diners' phones. It was fixed and is now covered by a test. |
| Someone orders or snoops from outside the table | Per-visit code, access revoked on payment or close, one-step disconnect, a restricted client API and per-person PINs with server-side permissions. |
| A design tool invents menu facts or legal claims | Generated screens were used for layout only; all content comes from the official data. |
| Personal data | None collected: diners do not sign up. The dataset is synthetic; waiter names are fictitious. |

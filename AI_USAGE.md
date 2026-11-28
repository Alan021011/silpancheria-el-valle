# AI Usage Declaration

_Kept up to date during the event._

## 1. AI tools used
| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | Transcribing the official dataset into JSON, checking the expected results of the test case, writing code and tests, drafting documentation. |
| Claude Opus 5.5 (Anthropic API) | Inside the product: purchase and menu-price recommendations for the admin. |

## 2. What the team decided, designed or built directly
- The choice of AI tasks (smart purchasing + price impact), because they match the live-demo case.
- The split between deterministic modules and the AI module (see the table in README.md).
- The traditional rule used as the baseline and the metrics used to compare plans.
- How the ambiguous rules in the brief were interpreted (see `data/README.md`).
- A person reviews every AI suggestion; approving only records the decision.

## 3. AI inside the product
- **Input:** facts computed by code from the official data: stock, minimums, forecast need for the next day, waste per day, price trend and margins. The model does not calculate them.
- **Output:** a JSON plan (Zod schema) with purchases, price actions, a summary and a confidence level.
- **Guardrails:**
  - Supplies and products that do not exist are dropped.
  - Suppliers and costs always come from the catalog.
  - Quantities are rounded.
  - Price increases are capped at +20% in 0.50 Bs steps.
  - A warning appears if the AI skips a supply that is below minimum.
- **Human in the loop:** the admin approves or rejects with a note. Nothing is applied automatically; the admin changes stock or prices outside the AI panel.
- **Fallback:** without an API key, or if the model fails or refuses, the traditional-rule plan is shown with a clear notice.

## 4. Risks identified and mitigations
| Risk | Mitigation |
|---|---|
| The model invents supplies, suppliers or prices | Facts are passed in; the validator drops unknown IDs and recomputes costs from the catalog. |
| Extreme price suggestions | Hard cap of +20% per step in 0.50 Bs increments, plus human approval. |
| The model is unavailable during the demo | Rule-based fallback, labeled in the UI. |
| A forecast that looks more certain than it is | The forecast method and the observed days are shown under "Supuestos" (assumptions). |
| AI-generated code with hidden errors | Deterministic rules are tested against every expected value of the official case (26 tests). |
| Personal data | None is used: the dataset is synthetic business data from the organizers. |

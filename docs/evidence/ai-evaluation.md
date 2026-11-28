# AI evaluation on the official case

Live model `gpt-6.2-sol`, 28 Nov 2026, 5 consecutive runs on the same state (official case: beef at 56 Bs/kg and orders #101–#103). Raw output: [`ai-eval-raw.json`](ai-eval-raw.json). Reproduce with `node scripts/evaluate-ai.mjs http://localhost:3000 5` (billed calls; resets the app state).

## Runs

| Run | Seconds | Tokens in / out | Guardrail warnings | Supplies below minimum | Purchase cost (Bs) | Avg dish margin | Proposed prices (Bs): classic / special / trancapecho |
|---|---|---|---|---|---|---|---|
| 1 | 9.7 | 2127 / 708 | 0 | 0 | 175.08 | 53.98% | keep / 37.00 / keep |
| 2 | 9.6 | 2127 / 708 | 0 | 0 | 175.08 | 55.43% | 29.50 / 37.00 / 23.00 |
| 3 | 9.2 | 2127 / 706 | 0 | 0 | 175.08 | 56.39% | 30.00 / 38.00 / 23.50 |
| 4 | 8.3 | 2127 / 657 | 0 | 0 | 175.08 | 56.19% | 30.00 / 37.50 / 23.50 |
| 5 | 10.3 | 2127 / 671 | 0 | 0 | 175.08 | 54.98% | 29.00 / 36.50 / 23.00 |

## Comparison

| | Traditional rule | Forecast formula (no AI) | AI (5 runs) |
|---|---|---|---|
| Supplies below minimum at next close | 3 (beef, potato, orange) | 0 | 0 in 5/5 |
| Purchase cost (Bs) | 136.96 | 175.08 | 175.08 in 5/5 |
| Menu price changes | none | none | varies between runs |

The forecast formula is `buy = forecast need + minimum stock − current stock`.

## What this shows
- **Reliability:** 5/5 responses matched the schema and none triggered a guardrail warning. An independent recomputation from the official data confirmed the stock quantities of an earlier run with the same inputs.
- **Purchasing:** the AI beats the traditional rule, but **its quantities are identical to the forecast formula**. On this case the AI adds no purchasing accuracy over a simple non-AI calculation. It adds the written justification.
- **Prices:** this is where the model makes a judgment, and it is **not stable**. The special silpancho is raised in 5/5 runs (36.50–38.00 Bs); the classic and the trancapecho in 4/5 (29.00–30.00 and 23.00–23.50 Bs). Every proposal needs the admin's approval.

## Limits of this evaluation
- One scenario only. It does not show how the model behaves on other data.
- The demand forecast uses two observed days.
- The higher average margin comes from the higher prices. It assumes demand does not change, which was not measured.

## One run after the admin update (28 Nov 2026)
The facts sent to the model now include the latest price change next to the change since the first price on record, so this run is **not** part of the five above.

| Seconds | Tokens in / out | Supplies below minimum | Purchase cost (Bs) | Avg dish margin | Proposed prices (Bs): classic / special / trancapecho |
|---|---|---|---|---|---|
| about 12 | 2245 / 661 | 0 | 175.08 | 55.0% | 29.00 / 36.50 / 23.00 |

- The purchase quantities again equal the forecast formula (2625 g beef, 400 g potato, 3567 g orange). The admin screen now says so next to the comparison.
- The model quoted the beef rise as 16.67% for the latest update, the same figure the screen shows.
- Approving it applied the three new menu prices.

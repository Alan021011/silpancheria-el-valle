# AI Usage Declaration

_Kept up to date during the event._

## 1. AI tools used
| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | Transcribing the official dataset into JSON, checking the expected results of the test case, drafting documentation and code. |

## 2. What the team decided, designed or built directly
- Interpretation of ambiguous rules in the brief (see `data/README.md`).
- _To be completed._

## 3. AI inside the product
_To be defined: which AI option(s), model, and which modules use AI and which do not (and why)._

## 4. Risks identified and mitigations
| Risk | Mitigation |
|---|---|
| AI-generated code with hidden errors | Deterministic inventory and cost rules are checked against the official expected results. |
| Wrong numbers copied from the brief | Every value in `data/` was recalculated with a script and matches the official results. |
| _To be completed_ | |

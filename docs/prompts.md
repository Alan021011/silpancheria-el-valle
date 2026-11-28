# Prompts, configuration and resources

Everything below that is in a code block is copied verbatim. Prompts sent to the models are in the language they were written in.

## 1. AI inside the product (OpenAI)
Source: [`src/lib/ai/openai.ts`](../src/lib/ai/openai.ts).

### System instructions
`20` is the value of `MAX_RAISE` in the code.

```text
Eres el asistente de compras y precios de "Silpanchería El Valle", un restaurante de Cochabamba (Bolivia).
Recibes datos ya calculados por el sistema (stock, mínimos, necesidad prevista de la siguiente jornada, mermas, precios y márgenes).

Reglas:
- Usa SOLO los datos recibidos. No inventes insumos, proveedores, precios ni ventas. Si un dato falta, dilo en el resumen.
- Cantidades en la unidad de cada insumo (g, ml o unid).
- price_change_pct se mide desde el primer precio del historial; latest_change_pct es el último cambio de precio registrado. Al citar una variación, di respecto a cuál de los dos.
- Objetivo de compras: que ningún insumo se agote en la siguiente jornada y que termine la jornada sobre su stock mínimo (stock + compra - necesidad >= mínimo), sin comprar mucho más de eso. Si el precio de un insumo acaba de subir, evita acumular stock de más.
- Precios del menú: puedes proponer subir un plato si su margen cayó claramente frente a su margen base por el alza de un insumo. Subida máxima 20% y en pasos de 0.50 Bs. Considera que los clientes pueden ser sensibles al precio: si la caída es pequeña, mantén el precio y explica.
- Responde en español, claro y corto. Una persona revisará y aprobará tu propuesta.
```

### Input message
`facts` holds the figures computed by code (stock, minimums, next-day need, waste, prices, margins) and `ruleSummary` describes the traditional rule.

```text
Datos del negocio (JSON):
${JSON.stringify(facts)}

Regla tradicional del restaurante, para comparar: ${ruleSummary}

Propón el plan de compras para la siguiente jornada y los ajustes de precio del menú.
```

### Configuration
| Setting | Value |
|---|---|
| API | OpenAI Responses API (`client.responses.parse`) |
| Model | `gpt-6.2-sol` by default, `OPENAI_MODEL` overrides it |
| Reasoning effort | `low` |
| `max_output_tokens` | 8000 |
| Response storage | `store: false` |
| Timeout and retries | 45 s, 1 retry |
| Output format | JSON schema built with Zod (`PlanSchema`): summary, confidence, purchases and price actions |

The five runs in [`evidence/ai-evaluation.md`](evidence/ai-evaluation.md) used the instructions as they were before the model also received the latest price change (the `price_change_pct` / `latest_change_pct` rule). The later run in that file used the text above.

Guardrails applied to the answer: [`src/lib/ai/validate.ts`](../src/lib/ai/validate.ts).

## 2. Waiter screens (Google Stitch)
Claude Code wrote these prompts at the team's request and sent them through the Stitch connector. The generated screens were used for layout only and rebuilt by hand in React; invented content was left out (see [`../AI_USAGE.md`](../AI_USAGE.md)).

### Atención (the request timed out; the screen appeared in the project later)
Model `GEMINI_3_8_FLASH`, device `MOBILE`.

```text
Mobile app screen for a WAITER at a traditional Cochabamba restaurant called "Silpanchería El Valle". All UI text in Spanish. The waiter uses it one-handed during rush hour: large touch targets (min 44px), high contrast, very scannable.

Style: warm and practical. Primary deep brown #78350F, warm off-white background #FFFBEB, white cards with soft borders, amber for "needs action", red for "table calling", green for "ready to serve". Font Geist or Inter. Rounded corners 12-16px. No food photos, no illustrations.

Screen "Atención" (service inbox):
- Top bar: waiter name "Carlos (demo)", subtitle "Mesas 1, 3 y 5", a language button "EN", and an exit button.
- Row of three small counters: "Por confirmar 1", "Llamadas 1", "Para llevar a mesa 1".
- Section "Por confirmar": card for order #104, "Mesa 3", waiting time "hace 2 min", items "2× Silpancho Clásico", "1× Jugo de Naranja", a customer note "Sin locoto", total "66.00 Bs". Primary button "Aprobar y enviar a cocina". Secondary buttons "Voy a verificar" and "Rechazar".
- Section "Llamadas de mesa": red card "Mesa 5 pide la cuenta · pagará con QR", button "Voy".
- Section "Listo para servir": green card "#103 · Barra · Mesa 1", "2× Soda", button "Llevar a la mesa".
- Bottom navigation with three tabs: "Atención" (active, with red badge 3), "Mis mesas", "Tomar pedido".
```

### Cobrar Mesa 3
Model `GEMINI_3_8_FLASH`, device `MOBILE`.

```text
Waiter mobile screen "Cobrar Mesa 3", all text in Spanish, same restaurant app.
- Top bar with back arrow, title "Cobrar · Mesa 3", subtitle "2 pedidos · Carlos (demo)".
- Account card with lines: "6 × Silpancho Clásico  168.00 Bs", "4 × Jugo de Naranja  40.00 Bs", and a very large total "208.00 Bs".
- Note under card: "El cliente avisó que pagará con QR".
- "Forma de pago" segmented selector with three large buttons: "Efectivo", "QR", "Tarjeta". "Efectivo" selected.
- Field "Monto" prefilled 208.00 and field "Recibido" 250.00, with a highlighted box "Cambio: 42.00 Bs".
- Link button "+ Agregar otra forma de pago" for split or mixed payment.
- Small print: "Registro interno. No es una factura."
- Sticky bottom primary button "Registrar pago y cerrar mesa".
```

### Mis mesas
Model `GEMINI_3_8_FLASH`, device `MOBILE`.

```text
Waiter mobile screen "Mis mesas", all text in Spanish, same restaurant app. Do not invent extra data, descriptions, guest counts or taxes; use only what is listed.
- Top bar: "Carlos (demo)", subtitle "3 mesas asignadas", button "EN", button "Salir".
- Legend of table states with colors.
- 2-column grid of large table cards:
  "Mesa 1", state chip "Pide la cuenta" (red), "80.00 Bs".
  "Mesa 3", state chip "Por confirmar" (amber), "208.00 Bs".
  "Mesa 5", state chip "Libre" (neutral), button "Abrir mesa".
- Below, an expanded detail panel for "Mesa 3": table code "4821" very large, buttons "Ver QR", "Código nuevo", "Desconectar celulares", list "Cuenta: 208.00 Bs", primary button "Cobrar", secondary button "Tomar pedido".
- Bottom navigation: "Atención", "Mis mesas" (active), "Tomar pedido".
```

### Tomar pedido
Model `GEMINI_3_8_FLASH`, device `MOBILE`.

```text
Waiter mobile screen "Tomar pedido", all text in Spanish, same restaurant app. Do not invent descriptions, photos, guest counts, taxes or extra products; use only what is listed.
- Top bar: "Carlos (demo)", subtitle "Tomar pedido".
- Destination selector chips: "Mesa 1", "Mesa 3" (selected), "Mesa 5", "Para llevar".
- Section "Platos": rows with name, price and large minus / quantity / plus stepper: "Silpancho Clásico Cochabambino 28.00 Bs" (quantity 2, small label "Quedan 3"), "Silpancho Especial 35.00 Bs" (0), "Trancapecho 22.00 Bs" (0).
- Section "Bebidas": "Jugo de Naranja Natural (400 ml) 10.00 Bs" (1), "Soda Personal (500 ml) 8.00 Bs" (0).
- Text field "Nota para cocina" with value "Sin locoto".
- Sticky bar above bottom navigation: "3 productos · 66.00 Bs" and primary button "Enviar a cocina".
- Bottom navigation: "Atención", "Mis mesas", "Tomar pedido" (active).
```

## 3. Development assistant (Claude Code)
The team directed Claude Code through chat messages in Spanish during the event. The full chat log is not included in this repository. Two inputs are worth naming:

- For the diner's menu, the team pasted the integration prompt and code of the carousel from its [21st.dev page](https://21st.dev/@kedhareswer/components/dish-orbit-carousel) and asked for it to be adapted to the restaurant and wired to the existing functions.
- That request invoked the `ui-ux-pro-max` skill, a set of UI design guidelines for Claude Code.

Claude was also used to draft the presentation.

## 4. Configuration and resources
| What | Where |
|---|---|
| Environment variables (names and empty examples) | [`../.env.example`](../.env.example) |
| Official challenge data and how it was read | [`../data/`](../data/) |
| Expected results of the live case | [`../data/caso_practico.json`](../data/caso_practico.json) |
| Evaluation script and raw results of the five runs | [`../scripts/evaluate-ai.mjs`](../scripts/evaluate-ai.mjs), [`evidence/ai-eval-raw.json`](evidence/ai-eval-raw.json) |
| Third-party code and licenses | [`../README.md`](../README.md) |
| Menu drawings made for this project | [`../public/ilustraciones/`](../public/ilustraciones/) |
| Product photos | Not in the repository (see [`../public/productos/README.md`](../public/productos/README.md)) |

No fine-tuning, retrieval index or training data is used.

# Official dataset

Source: Hackathon Cochabamba 2026 reference data package, "Silpanchería El Valle". It is synthetic business data provided by the organizers and contains no personal data. Values are copied as given. Units: solids in `g` or `unid`, liquids in `ml`; prices in Bolivianos (Bs) per unit.

| File | Content |
|---|---|
| `01_menu.json` | 5 products (3 dishes, 2 drinks), area, price, base cost |
| `02_recetas.json` | Recipe quantities per product + takeaway packaging rule |
| `03_proveedores.json` | 8 suppliers |
| `04_precios_historicos.json` | Historical purchase prices |
| `05_inventario.json` | 13 supplies: unit cost, initial stock, minimum stock |
| `06_pedidos_ventas.json` | Recent sales and the three test-case orders |
| `07_mermas.json` | Waste log |
| `caso_practico.json` | Official live-demo scenario and expected results |

## How ambiguities in the brief were interpreted
1. **12 vs 13 supplies:** the brief says 12 but lists 13 (including INS-13, packaging). We use all **13**.
2. **Takeaway packaging:** one rule says "1 per takeaway order", another says "1 per dish", and the test case expects **8** containers for order #102 (4 + 4 dishes, the 2 sodas excluded). We use **1 container per dish**, and drinks use none.
3. **Starting stock:** the expected 440 g of beef only works from the **initial stock**, without deducting orders PED-098 to 100 or the waste log. Those history records feed the AI only.
4. **Rounding:** costs are computed at full precision and rounded to 2 decimals only for display. For example, the Trancapecho costs 9.545 → 9.55 Bs.
5. **Packaging cost in margins:** menu margins exclude packaging, as in the official table. The extra 0.80 Bs per takeaway dish is shown separately.

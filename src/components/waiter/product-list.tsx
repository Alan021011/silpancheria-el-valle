"use client";
// Menu with large steppers, shared by "new order" and "edit order".
import { Minus, Plus } from "lucide-react";
import { useApp } from "@/components/app-context";
import { catalog } from "@/lib/domain/catalog";
import { maxUnits } from "@/lib/domain/engine";
import type { Category, OrderItem, Quantities } from "@/lib/domain/types";
import { money, useWaiter } from "./ui";

export const toItems = (qty: Quantities): OrderItem[] =>
  Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([product_id, q]) => ({ product_id, qty: q }));

export function ProductList({ qty, onChange, prices }: { qty: Quantities; onChange: (q: Quantities) => void; prices?: Quantities }) {
  const { view, w } = useWaiter();
  const { productName } = useApp();
  const sections: { category: Category; title: string }[] = [
    { category: "Platos", title: w.dishes },
    { category: "Bebidas", title: w.drinks },
  ];

  return (
    <div className="space-y-4">
      {sections.map((sec) => (
        <section key={sec.category}>
          <h3 className="mb-2 font-bold">{sec.title}</h3>
          <ul className="divide-y divide-wt-high overflow-hidden rounded-2xl bg-white shadow-sm">
            {catalog.products
              .filter((p) => p.category === sec.category)
              .map((p) => {
                const n = qty[p.id] ?? 0;
                const available = maxUnits(catalog, view.stock, p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{productName(p.id)}</div>
                      <div className="num text-sm text-wt-muted">{money(prices?.[p.id] ?? view.menuPrices[p.id])}</div>
                      {available <= 5 && (
                        <span className={`text-xs font-bold ${available === 0 ? "text-wt-red" : "text-wt-amber-ink"}`}>
                          {available === 0 ? w.soldOut : w.left(available)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onChange({ ...qty, [p.id]: Math.max(0, n - 1) })}
                      disabled={n === 0}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-wt-soft text-wt-deep disabled:opacity-40"
                      aria-label={`− ${productName(p.id)}`}
                    >
                      <Minus size={20} />
                    </button>
                    <span className="num w-6 text-center text-lg font-bold">{n}</span>
                    <button
                      type="button"
                      onClick={() => onChange({ ...qty, [p.id]: n + 1 })}
                      disabled={n >= available}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-wt-primary text-white disabled:opacity-40"
                      aria-label={`+ ${productName(p.id)}`}
                    >
                      <Plus size={20} />
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

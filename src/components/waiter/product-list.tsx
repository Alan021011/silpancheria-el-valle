"use client";
// Menu with large steppers, shared by "new order" and "edit order".
import { Minus, Plus } from "lucide-react";
import { useApp } from "@/components/app-context";
import { FLAVOR_NAMES, lineKey, MENU, qtyOf, SODA_FLAVORS, SODA_ID } from "@/lib/domain/menu";
import type { Category, Quantities } from "@/lib/domain/types";
import { money, useWaiter } from "./ui";

interface StepperProps {
  label: string;
  n: number;
  canAdd: boolean;
  onChange: (n: number) => void;
}

function Stepper({ label, n, canAdd, onChange }: StepperProps) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, n - 1))}
        disabled={n === 0}
        className="flex h-11 w-11 items-center justify-center rounded-xl bg-wt-soft text-wt-deep disabled:opacity-40"
        aria-label={`− ${label}`}
      >
        <Minus size={20} />
      </button>
      <span className="num w-6 text-center text-lg font-bold">{n}</span>
      <button
        type="button"
        onClick={() => onChange(n + 1)}
        disabled={!canAdd}
        className="flex h-11 w-11 items-center justify-center rounded-xl bg-wt-primary text-white disabled:opacity-40"
        aria-label={`+ ${label}`}
      >
        <Plus size={20} />
      </button>
    </div>
  );
}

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
            {MENU.filter((p) => p.category === sec.category).map((p) => {
              const available = view.available[p.id] ?? 0;
              const canAdd = qtyOf(qty, p.id) < available;
              const info = (
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{productName(p.id)}</div>
                  <div className="num text-sm text-wt-muted">{money(prices?.[p.id] ?? view.menuPrices[p.id])}</div>
                  {available <= 5 && (
                    <span className={`text-xs font-bold ${available === 0 ? "text-wt-red" : "text-wt-amber-ink"}`}>
                      {available === 0 ? w.soldOut : w.left(available)}
                    </span>
                  )}
                </div>
              );
              const stepper = (key: string, label: string) => (
                <Stepper label={label} n={qty[key] ?? 0} canAdd={canAdd} onChange={(n) => onChange({ ...qty, [key]: n })} />
              );

              if (p.id !== SODA_ID)
                return (
                  <li key={p.id} className="flex items-center gap-3 p-3">
                    {info}
                    {stepper(p.id, productName(p.id))}
                  </li>
                );

              // One soda, one stepper per brand. "No brand" only shows for orders that came without one.
              const brands = [...SODA_FLAVORS.map((f) => ({ key: lineKey(p.id, f), name: FLAVOR_NAMES[f] })), ...(qty[p.id] ? [{ key: p.id, name: w.noBrand }] : [])];
              return (
                <li key={p.id} className="p-3">
                  {info}
                  <ul className="mt-2 space-y-2">
                    {brands.map((b) => (
                      <li key={b.key} className="flex items-center justify-between gap-3 rounded-xl bg-wt-low py-1.5 pl-3 pr-1.5">
                        <span className="text-sm font-semibold">{b.name}</span>
                        {stepper(b.key, `${productName(p.id)} ${b.name}`)}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

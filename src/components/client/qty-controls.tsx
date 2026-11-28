"use client";
// Add and remove units, shared by the carousel and the list. The soda has one
// stepper per brand; all brands share the stock that is left.
import { Minus, Plus } from "lucide-react";
import { clientDict } from "@/lib/i18n-client";
import type { Lang } from "@/lib/i18n";
import { FLAVOR_NAMES, lineKey, productName, qtyOf, SODA_FLAVORS, SODA_ID, type SodaFlavor } from "@/lib/domain/menu";
import type { Quantities } from "@/lib/domain/types";
import type { ClientProduct } from "@/lib/state/client-view";

interface Props {
  product: ClientProduct;
  cart: Quantities;
  setCart: (fn: (c: Quantities) => Quantities) => void;
  lang: Lang;
  /** Called when the diner touches a soda brand, so its picture can be shown. */
  onFlavor?: (flavor: SodaFlavor) => void;
}

function Stepper({ label, n, canAdd, onChange }: { label: string; n: number; canAdd: boolean; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, n - 1))}
        disabled={n === 0}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-900/30 bg-white text-amber-950 disabled:opacity-30"
        aria-label={`− ${label}`}
      >
        <Minus size={20} aria-hidden />
      </button>
      <span className="num w-6 text-center text-lg font-bold">{n}</span>
      <button
        type="button"
        onClick={() => onChange(n + 1)}
        disabled={!canAdd}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-900 text-white disabled:opacity-30"
        aria-label={`+ ${label}`}
      >
        <Plus size={20} aria-hidden />
      </button>
    </div>
  );
}

export function PriceAndStock({ product, lang }: { product: ClientProduct; lang: Lang }) {
  const t = clientDict[lang];
  return (
    <div>
      <div className="num text-xl font-bold text-amber-950">{product.price_bs.toFixed(2)} Bs</div>
      {product.available === 0 ? (
        <span className="text-xs font-bold text-red-700">{t.soldOut}</span>
      ) : product.available <= 5 ? (
        <span className="text-xs font-semibold text-amber-800">
          {t.left} {product.available}
        </span>
      ) : (
        <span className="text-xs text-emerald-800">{t.available}</span>
      )}
    </div>
  );
}

/** One stepper for most products; one row per brand for the soda. */
export function QtyControls({ product, cart, setCart, lang, onFlavor }: Props) {
  const canAdd = qtyOf(cart, product.id) < product.available;
  const stepper = (key: string, label: string, flavor?: SodaFlavor) => (
    <Stepper
      label={label}
      n={cart[key] ?? 0}
      canAdd={canAdd}
      onChange={(n) => {
        if (flavor) onFlavor?.(flavor);
        setCart((c) => ({ ...c, [key]: n }));
      }}
    />
  );

  if (product.id !== SODA_ID) return stepper(product.id, productName(product.id, lang));

  return (
    <ul className="w-full space-y-1.5" aria-label={clientDict[lang].chooseBrand}>
      {SODA_FLAVORS.map((f) => (
        <li key={f} className="flex items-center justify-between gap-2 rounded-2xl bg-amber-100/70 py-1 pl-3 pr-1">
          <button type="button" onClick={() => onFlavor?.(f)} className="min-h-11 flex-1 text-left text-sm font-semibold text-amber-950">
            {FLAVOR_NAMES[f]}
          </button>
          {stepper(lineKey(product.id, f), `${productName(product.id, lang)} ${FLAVOR_NAMES[f]}`, f)}
        </li>
      ))}
    </ul>
  );
}

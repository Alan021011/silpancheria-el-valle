"use client";
// The diner's menu, as a carousel or as a quick list. Both use the same cart,
// live availability and prices.
import { GalleryHorizontal, List } from "lucide-react";
import { useState } from "react";
import { DishOrbitCarousel, type CarouselDish } from "@/components/ui/dish-orbit-carousel";
import { clientDict } from "@/lib/i18n-client";
import type { Lang } from "@/lib/i18n";
import { FLAVOR_NAMES, ingredientNames, productName, qtyOf, SODA_ID, type SodaFlavor } from "@/lib/domain/menu";
import type { Category, Quantities } from "@/lib/domain/types";
import type { ClientProduct } from "@/lib/state/client-view";
import { productMedia } from "./product-media";
import { PriceAndStock, QtyControls } from "./qty-controls";

export type MenuMode = "carousel" | "list";

interface Props {
  menu: ClientProduct[];
  photos: Record<string, number>;
  cart: Quantities;
  setCart: (fn: (c: Quantities) => Quantities) => void;
  lang: Lang;
  mode: MenuMode;
  onMode: (mode: MenuMode) => void;
  index: number;
  onIndex: (index: number) => void;
}

export function MenuView({ menu, photos, cart, setCart, lang, mode, onMode, index, onIndex }: Props) {
  const t = clientDict[lang];
  const [flavor, setFlavor] = useState<SodaFlavor>("cocacola");
  const byId = (id: string) => menu.find((p) => p.id === id)!;
  const categoryName = (c: Category) => (c === "Platos" ? t.dishes : t.drinks);

  const dishes: CarouselDish[] = menu.map((p) => {
    const m = productMedia(p.id, flavor, photos);
    return {
      id: p.id,
      ...m.names[lang],
      eyebrow: `${categoryName(p.category)} · ${t.from} ${p.area === "Cocina" ? t.kitchen : t.bar}`,
      image: m.photo,
      fallback: m.drawing,
      alt: p.id === SODA_ID ? `${productName(p.id, lang)} ${FLAVOR_NAMES[flavor]}` : productName(p.id, lang),
      fit: m.fit,
      accent: m.accent,
      count: qtyOf(cart, p.id),
      caption: m.own ? "" : p.id === "PROD-04" ? t.juicePhoto : t.refPhoto,
    };
  });

  return (
    <div>
      <div className="mx-4 my-2 grid grid-cols-2 gap-1 rounded-full bg-amber-100 p-1" role="group" aria-label={t.menuViews}>
        {(["carousel", "list"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMode(m)}
            aria-pressed={mode === m}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold ${mode === m ? "bg-white text-amber-950 shadow-sm" : "text-amber-900"}`}
          >
            {m === "carousel" ? <GalleryHorizontal size={18} aria-hidden /> : <List size={18} aria-hidden />}
            {m === "carousel" ? t.carousel : t.list}
          </button>
        ))}
      </div>

      {mode === "carousel" ? (
        <DishOrbitCarousel
          dishes={dishes}
          index={index}
          onIndexChange={onIndex}
          labels={{ region: t.menuTab, previous: t.previousDish, next: t.nextDish, thumbnails: t.chooseDish, illustration: t.illustration }}
          renderActions={(d) => {
            const product = byId(d.id);
            const soda = d.id === SODA_ID;
            return (
              <div className={soda ? "space-y-2" : "flex items-center justify-between gap-3"}>
                <PriceAndStock product={product} lang={lang} />
                <QtyControls product={product} cart={cart} setCart={setCart} lang={lang} onFlavor={setFlavor} />
              </div>
            );
          }}
          renderDetails={(d) => {
            const ingredients = ingredientNames(d.id, lang);
            return (
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="text-sm font-semibold text-amber-950">{productName(d.id, lang)}</p>
                {ingredients.length > 0 && (
                  <>
                    <p className="mt-2 text-xs text-stone-600">{t.ingredients}</p>
                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {ingredients.map((x) => (
                        <li key={x} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs text-amber-950 ring-1 ring-amber-900/15">
                          {x}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            );
          }}
        />
      ) : (
        <div className="space-y-5 px-4">
          {(["Platos", "Bebidas"] as const).map((category) => (
            <section key={category}>
              <h2 className="mb-2 font-bold text-amber-950">{categoryName(category)}</h2>
              <ul className="space-y-2">
                {menu
                  .filter((p) => p.category === category)
                  .map((p) => (
                    <li
                      key={p.id}
                      className={`rounded-2xl bg-white p-3 shadow-sm ${p.id === SODA_ID ? "space-y-2" : "flex items-center justify-between gap-3"} ${p.available === 0 ? "opacity-60" : ""}`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium">{productName(p.id, lang)}</div>
                        <PriceAndStock product={p} lang={lang} />
                      </div>
                      <QtyControls product={p} cart={cart} setCart={setCart} lang={lang} />
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

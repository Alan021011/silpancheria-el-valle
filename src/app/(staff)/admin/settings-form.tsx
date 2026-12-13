"use client";
// The owner adapts the app to their restaurant: name, tables, waiters, sale
// prices and their own dish photos.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { productMedia } from "@/components/client/product-media";
import { bs, Card } from "@/components/shell";
import { catalog } from "@/lib/domain/catalog";
import { productCost } from "@/lib/domain/engine";
import { FLAVOR_NAMES, SODA_ID, type SodaFlavor } from "@/lib/domain/menu";
import { photoKey } from "@/lib/domain/photos";
import { demoWaiters, MAX_TABLES, waiterName } from "@/lib/domain/staff";
import { SODA_FLAVORS } from "@/lib/domain/types";
import type { SettingsInput } from "@/lib/state/settings";

const TEXT = {
  es: {
    place: "Restaurante",
    name: "Nombre",
    tables: "Número de mesas",
    waiters: "Meseros",
    waiter: "Mesero",
    prices: "Precios de venta",
    dish: "Producto",
    cost: "Insumos",
    price: "Precio (Bs)",
    margin: "Margen",
    limits: "Tiempos máximos (minutos)",
    limitsHelp: "Pasado este tiempo, la espera se marca como atrasada.",
    limit: { cocina: "Cocina", barra: "Barra", mesero: "Mesero" },
    save: "Guardar cambios",
    saved: "Guardado.",
    photos: "Fotos del menú",
    photosHelp: "Usen solo fotos propias. En el celular pueden tomarlas al momento. Sin foto propia se muestra la foto referencial o, si no hay, un dibujo.",
    add: "Subir foto",
    change: "Cambiar",
    remove: "Quitar",
    uploading: "Subiendo…",
    badPhoto: "No se pudo leer esa imagen.",
    later: "Los platos, insumos y recetas todavía no se pueden cambiar desde aquí.",
  },
  en: {
    place: "Restaurant",
    name: "Name",
    tables: "Number of tables",
    waiters: "Waiters",
    waiter: "Waiter",
    prices: "Sale prices",
    dish: "Product",
    cost: "Ingredients",
    price: "Price (Bs)",
    margin: "Margin",
    limits: "Longest waits (minutes)",
    limitsHelp: "Past this, a wait is marked as late.",
    limit: { cocina: "Kitchen", barra: "Bar", mesero: "Waiter" },
    save: "Save changes",
    saved: "Saved.",
    photos: "Menu photos",
    photosHelp: "Use only your own photos. On a phone you can take them on the spot. Without your own photo the reference one is shown, or a drawing if there is none.",
    add: "Upload photo",
    change: "Change",
    remove: "Remove",
    uploading: "Uploading…",
    badPhoto: "That image could not be read.",
    later: "Dishes, supplies and recipes cannot be changed here yet.",
  },
};

const input = "mt-1 min-h-11 w-full rounded-lg border bg-white px-3";

/** Reduces a phone photo to a small JPEG before sending it. */
async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent pictures get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function SettingsForm() {
  const { state, lang, t, call, productName } = useApp();
  // Only what was edited is kept here; everything else follows the live data.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  if (!state) return null;
  const x = TEXT[lang];
  const { settings } = state;

  const field = (key: string, current: string) => ({
    value: draft[key] ?? current,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setMsg(null);
      setDraft((d) => ({ ...d, [key]: e.target.value }));
    },
  });
  const fail = (e: unknown) => setMsg({ ok: false, text: (e as Error).message });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const changes: SettingsInput = {};
    for (const [key, value] of Object.entries(draft)) {
      const [kind, id] = key.split(":");
      if (kind === "restaurant") changes.restaurant = value;
      if (kind === "tables") changes.tables = Number(value);
      if (kind === "waiter") (changes.waiter_names ??= {})[id] = value;
      if (kind === "limit") changes.limits = { ...changes.limits, [id]: Number(value) };
      if (kind === "price") (changes.menu_prices ??= {})[id] = Number(value.replace(",", "."));
    }
    try {
      await call("/api/settings", "POST", changes);
      setDraft({});
      setMsg({ ok: true, text: x.saved });
    } catch (err) {
      fail(err);
    }
  }

  async function upload(key: string, image: () => Promise<string | null>) {
    setMsg(null);
    setUploading(key);
    try {
      await call("/api/photos", "POST", { key, image: await image() });
    } catch (err) {
      fail(err);
    }
    setUploading(null);
  }

  const pictures: { id: string; flavor: SodaFlavor; name: string }[] = catalog.products.flatMap((p) =>
    p.id === SODA_ID
      ? SODA_FLAVORS.map((f) => ({ id: p.id, flavor: f, name: FLAVOR_NAMES[f] }))
      : [{ id: p.id, flavor: "cocacola" as const, name: productName(p.id) }],
  );

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={x.place}>
            <label className="block text-sm">
              {x.name}
              <input {...field("restaurant", settings.restaurant)} maxLength={40} className={input} />
            </label>
            <label className="mt-3 block text-sm">
              {x.tables}
              <input {...field("tables", String(settings.tables))} type="number" min={1} max={MAX_TABLES} inputMode="numeric" className={input} />
            </label>
          </Card>
          <Card title={x.waiters}>
            <div className="space-y-3">
              {demoWaiters.map((w, i) => (
                <label key={w.id} className="block text-sm">
                  {x.waiter} {i + 1}
                  <input {...field(`waiter:${w.id}`, waiterName(w.id, settings.waiter_names))} maxLength={30} className={input} />
                </label>
              ))}
            </div>
          </Card>
        </div>

        <Card title={x.limits}>
          <p className="mb-2 text-sm text-stone-600">{x.limitsHelp}</p>
          <div className="grid grid-cols-3 gap-3">
            {(["cocina", "barra", "mesero"] as const).map((k) => (
              <label key={k} className="block text-sm">
                {x.limit[k]}
                <input {...field(`limit:${k}`, String(settings.limits[k]))} type="number" min={1} max={120} inputMode="numeric" className={input} />
              </label>
            ))}
          </div>
        </Card>

        <Card title={x.prices}>
          <div className="overflow-x-auto">
            <table className="num w-full text-sm">
              <thead>
                <tr className="text-left text-stone-600">
                  <th className="py-1 font-medium">{x.dish}</th>
                  <th className="px-2 py-1 font-medium">{x.cost}</th>
                  <th className="px-2 py-1 font-medium">{x.price}</th>
                  <th className="py-1 text-right font-medium">{x.margin}</th>
                </tr>
              </thead>
              <tbody>
                {catalog.products.map((p) => {
                  const cost = productCost(catalog, p.id, state.prices);
                  const price = Number((draft[`price:${p.id}`] ?? String(state.menuPrices[p.id])).replace(",", "."));
                  return (
                    <tr key={p.id} className="border-t">
                      <td className="py-2">{productName(p.id)}</td>
                      <td className="whitespace-nowrap px-2">{bs(cost)}</td>
                      <td className="px-2">
                        <input {...field(`price:${p.id}`, String(state.menuPrices[p.id]))} inputMode="decimal" aria-label={`${x.price} ${productName(p.id)}`} className="min-h-11 w-20 rounded-lg border bg-white px-2" />
                      </td>
                      <td className={`text-right font-semibold ${price > cost ? "" : "text-red-700"}`}>{price > 0 ? `${Math.round(((price - cost) / price) * 100)}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <button disabled={!Object.keys(draft).length} className="min-h-11 rounded-lg bg-amber-900 px-5 text-sm font-semibold text-white disabled:opacity-40">
            {x.save}
          </button>
          {msg && (
            <p className={`text-sm ${msg.ok ? "text-emerald-800" : "text-red-700"}`} role={msg.ok ? "status" : "alert"}>
              {msg.ok ? msg.text : `${t.error}: ${msg.text}`}
            </p>
          )}
        </div>
      </form>

      <Card title={`📷 ${x.photos}`}>
        <p className="mb-3 text-sm text-stone-600">{x.photosHelp}</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {pictures.map(({ id, flavor, name }) => {
            const key = photoKey(id, flavor);
            const m = productMedia(id, flavor, settings.photos);
            return (
              <li key={key} className="rounded-xl border p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- local files */}
                <img src={m.photo} onError={(e) => !e.currentTarget.src.endsWith(m.drawing) && (e.currentTarget.src = m.drawing)} alt={name} className={`aspect-square w-full rounded-lg ${m.own ? "object-cover" : "object-contain"}`} />
                <p className="mt-1 text-sm font-semibold">{name}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-amber-900/20 px-3 text-sm font-semibold focus-within:ring-2">
                    {uploading === key ? x.uploading : m.own ? x.change : x.add}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      aria-label={`${x.add}: ${name}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) upload(key, () => toJpeg(file).catch(() => Promise.reject(new Error(x.badPhoto))));
                      }}
                    />
                  </label>
                  {m.own && (
                    <button type="button" onClick={() => upload(key, async () => null)} className="min-h-11 rounded-lg px-3 text-sm text-red-700">
                      {x.remove}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-xs text-stone-600">{x.later}</p>
    </div>
  );
}

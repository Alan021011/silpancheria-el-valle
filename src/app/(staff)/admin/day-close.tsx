"use client";
// End of the day: what was sold, collected, used, bought and lost on one date,
// and the backup of all the data.
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { bs, Card, fmtQty } from "@/components/shell";
import { catalog } from "@/lib/domain/catalog";
import { dayReport } from "@/lib/domain/day-report";
import { localDay } from "@/lib/domain/insights";
import { waiterName } from "@/lib/domain/staff";
import { PAY_METHODS } from "@/lib/state/model";

const TEXT = {
  es: {
    date: "Fecha",
    print: "Imprimir",
    sales: "Vendido",
    orders: (n: number) => `${n} ${n === 1 ? "pedido aprobado" : "pedidos aprobados"}`,
    collected: "Cobrado",
    pending: "Por cobrar (ahora)",
    anyDay: "incluye pedidos de otros días",
    margin: "Vendido menos insumos",
    cost: (v: string) => `insumos: ${v}, a precios actuales`,
    notProfit: "No descuenta sueldos, gas ni otros gastos.",
    purchases: "Compras",
    waste: "Mermas",
    ownWaste: "registradas en la app",
    money: "Cobros",
    efectivo: "Efectivo",
    qr: "QR",
    tarjeta: "Tarjeta",
    byWaiter: "Por mesero",
    products: "Productos vendidos",
    supplies: "Insumos consumidos",
    voided: "Pedidos anulados",
    nothing: "Sin movimientos en esta fecha.",
    backup: "Respaldo de los datos",
    backupHelp: "Se guarda una copia automática en la laptop antes del primer cambio de cada día, y antes de reiniciar o restaurar. Descarga una copia y guárdala en otro lugar, por si la laptop falla. Las fotos del menú no van en el archivo.",
    download: "Descargar respaldo",
    restore: "Restaurar desde un archivo",
    confirm: (name: string, orders: number, bills: number) => `"${name}" tiene ${orders} pedidos y ${bills} cobros. Reemplazará todos los datos actuales.`,
    yes: "Sí, restaurar",
    no: "Cancelar",
    restored: "Datos restaurados.",
    badFile: "No se pudo leer el archivo.",
  },
  en: {
    date: "Date",
    print: "Print",
    sales: "Sold",
    orders: (n: number) => `${n} approved ${n === 1 ? "order" : "orders"}`,
    collected: "Collected",
    pending: "Still to collect (now)",
    anyDay: "includes orders from other days",
    margin: "Sales minus ingredients",
    cost: (v: string) => `ingredients: ${v}, at current prices`,
    notProfit: "Wages, gas and other expenses are not deducted.",
    purchases: "Purchases",
    waste: "Waste",
    ownWaste: "recorded in the app",
    money: "Payments",
    efectivo: "Cash",
    qr: "QR",
    tarjeta: "Card",
    byWaiter: "By waiter",
    products: "Products sold",
    supplies: "Supplies used",
    voided: "Voided orders",
    nothing: "Nothing on this date.",
    backup: "Data backup",
    backupHelp: "A copy is saved on the laptop before the first change of each day, and before resetting or restoring. Download one and keep it somewhere else, in case the laptop fails. Menu photos are not in the file.",
    download: "Download backup",
    restore: "Restore from a file",
    confirm: (name: string, orders: number, bills: number) => `"${name}" holds ${orders} orders and ${bills} payments. It will replace all current data.`,
    yes: "Yes, restore",
    no: "Cancel",
    restored: "Data restored.",
    badFile: "The file could not be read.",
  },
};

export function DayClose() {
  const { state, lang, productName, supplyName } = useApp();
  const [day, setDay] = useState(() => localDay(new Date().toISOString()));
  if (!state) return null;
  const x = TEXT[lang];
  const r = dayReport(catalog, state, day);

  const figures = [
    { label: x.sales, value: bs(r.sales_bs), note: x.orders(r.orders) },
    { label: x.collected, value: bs(r.collected_bs), note: "" },
    { label: x.pending, value: bs(r.pending_bs), note: x.anyDay },
    { label: x.margin, value: bs(r.sales_bs - r.cost_bs), note: x.cost(bs(r.cost_bs)) },
    { label: x.purchases, value: bs(r.purchases_bs), note: "" },
    { label: x.waste, value: bs(r.waste_bs), note: x.ownWaste },
  ];
  const waiters = Object.entries(r.by_waiter);
  const products = catalog.products.filter((p) => r.units[p.id]);
  const supplies = catalog.supplies.filter((s) => r.consumed[s.id]);

  return (
    <div className="space-y-4">
      <h2 className="hidden text-xl font-bold print:block">{state.settings.restaurant}</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-stone-600">{x.date}</span>
          <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="mt-1 min-h-11 rounded-lg border bg-white px-2" />
        </label>
        <button type="button" onClick={() => window.print()} className="min-h-11 rounded-lg border border-amber-900/20 bg-white px-4 text-sm font-semibold print:hidden">
          🖨️ {x.print}
        </button>
      </div>

      <dl className="num grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {figures.map((f) => (
          <div key={f.label} className="rounded-2xl border border-amber-900/10 bg-white p-4">
            <dt className="text-sm text-stone-600">{f.label}</dt>
            <dd className="text-2xl font-bold">{f.value}</dd>
            {f.note && <dd className="text-xs text-stone-600">{f.note}</dd>}
          </div>
        ))}
      </dl>
      <p className="text-xs text-stone-600">{x.notProfit}</p>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={x.money}>
          <Rows rows={PAY_METHODS.map((m) => [x[m], bs(r.by_method[m])])} />
          {waiters.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">{x.byWaiter}</h3>
              <Rows rows={waiters.map(([id, total]) => [waiterName(id, state.settings.waiter_names), bs(total)])} />
            </>
          )}
        </Card>
        <Card title={x.products}>
          {products.length ? <Rows rows={products.map((p) => [productName(p.id), String(r.units[p.id])])} /> : <p className="text-sm text-stone-600">{x.nothing}</p>}
        </Card>
        <Card title={x.supplies}>
          {supplies.length ? <Rows rows={supplies.map((s) => [supplyName(s.id), fmtQty(r.consumed[s.id], s.unit)])} /> : <p className="text-sm text-stone-600">{x.nothing}</p>}
        </Card>
      </div>

      {r.voided.length > 0 && (
        <Card title={x.voided}>
          <Rows rows={r.voided.map((v) => [`#${v.id.replace("PED-", "")} · ${v.reason}`, bs(v.total_bs)])} />
        </Card>
      )}

      <Backup />
    </div>
  );
}

function Rows({ rows }: { rows: string[][] }) {
  return (
    <ul className="num text-sm">
      {rows.map(([label, value]) => (
        <li key={label} className="flex justify-between gap-3 border-t py-1.5 first:border-0">
          <span>{label}</span>
          <b className="whitespace-nowrap">{value}</b>
        </li>
      ))}
    </ul>
  );
}

interface Picked {
  name: string;
  data: { orders?: unknown[]; bills?: unknown[] };
}

/** A top-level component, so the data refresh does not lose the chosen file. */
function Backup() {
  const { lang, t, call } = useApp();
  const x = TEXT[lang];
  const [picked, setPicked] = useState<Picked | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be chosen again
    if (!file) return;
    setMsg(null);
    try {
      setPicked({ name: file.name, data: JSON.parse(await file.text()) });
    } catch {
      setPicked(null);
      setMsg({ ok: false, text: x.badFile });
    }
  }

  async function restore() {
    if (!picked) return;
    try {
      await call("/api/backup", "POST", picked.data);
      setMsg({ ok: true, text: x.restored });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setPicked(null);
  }

  return (
    <Card title={`💾 ${x.backup}`} className="print:hidden">
      <p className="mb-3 text-sm text-stone-600">{x.backupHelp}</p>
      <div className="flex flex-wrap items-center gap-3">
        <a href="/api/backup" download className="flex min-h-11 items-center rounded-lg bg-amber-900 px-4 text-sm font-semibold text-white">
          {x.download}
        </a>
        <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-amber-900/20 px-4 text-sm font-semibold focus-within:ring-2">
          {x.restore}
          <input type="file" accept="application/json,.json" onChange={choose} className="sr-only" />
        </label>
      </div>
      {picked && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3 text-sm" role="alertdialog" aria-label={x.restore}>
          <span className="text-red-800">{x.confirm(picked.name, picked.data?.orders?.length ?? 0, picked.data?.bills?.length ?? 0)}</span>
          <button type="button" onClick={restore} className="min-h-11 rounded-lg bg-red-700 px-3 font-semibold text-white">
            {x.yes}
          </button>
          <button type="button" onClick={() => setPicked(null)} className="min-h-11 rounded-lg border bg-white px-3">
            {x.no}
          </button>
        </div>
      )}
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-800" : "text-red-700"}`} role={msg.ok ? "status" : "alert"}>
          {msg.ok ? msg.text : `${t.error}: ${msg.text}`}
        </p>
      )}
    </Card>
  );
}

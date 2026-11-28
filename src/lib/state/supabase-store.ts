// Supabase persistence. Server only: uses the service role key, after the API route
// has checked the user's role. All writes go through the SQL functions.
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Recommendation } from "../ai/types";
import { catalog } from "../domain/catalog";
import { orderConsumption } from "../domain/engine";
import { TAKEAWAY, type Area, type OrderItem, type OrderMode, type TicketStatus } from "../domain/types";
import { DomainError, type AppState, type Order, type PriceChange } from "./state";
import type { Decision, Store } from "./store";

interface DbError {
  code?: string;
  message: string;
}

/** Errors raised by our SQL functions (P0001) are shown to the user. */
function unwrap<T>({ data, error }: { data: T | null; error: DbError | null }): T {
  if (error) {
    if (error.code === "P0001") throw new DomainError(error.message);
    throw new Error(`Supabase: ${error.message}`);
  }
  return data as T;
}

interface OrderRow {
  numero: number;
  modalidad: string;
  total: number;
  creado_en: string;
  mesas: { nombre: string } | null;
  pedido_items: { producto_id: string; cantidad: number; precio_unitario: number; costo_unitario: number }[];
  comandas: { area: Area; estado: TicketStatus; hora_creada: string; hora_preparacion: string | null; hora_listo: string | null }[];
}

function toOrder(r: OrderRow): Order {
  const items = r.pedido_items.map((i) => ({ product_id: i.producto_id, qty: i.cantidad }));
  const mode = r.modalidad === TAKEAWAY ? TAKEAWAY : r.mesas!.nombre;
  return {
    id: `PED-${r.numero}`,
    mode,
    items,
    total_bs: Number(r.total),
    consumed: orderConsumption(catalog, items, mode),
    unit_prices: Object.fromEntries(r.pedido_items.map((i) => [i.producto_id, Number(i.precio_unitario)])),
    unit_costs: Object.fromEntries(r.pedido_items.map((i) => [i.producto_id, Number(i.costo_unitario)])),
    tickets: [...r.comandas]
      .sort((a, b) => b.area.localeCompare(a.area)) // Cocina first
      .map((c) => ({
        area: c.area,
        status: c.estado,
        items: items.filter((i) => catalog.products.find((p) => p.id === i.product_id)!.area === c.area),
        updated_at: c.hora_listo ?? c.hora_preparacion ?? c.hora_creada,
      })),
    created_at: r.creado_en,
  };
}

export class SupabaseStore implements Store {
  private db: SupabaseClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

  async read(): Promise<AppState> {
    const [supplies, products, history, orders, recs] = await Promise.all([
      this.db.from("insumos").select("id, costo_unitario, stock").order("id"),
      this.db.from("productos").select("id, precio_venta").order("id"),
      this.db.from("precios_historicos").select("insumo_id, precio_unitario, fecha").eq("es_semilla", false).order("id"),
      this.db
        .from("pedidos")
        .select("numero, modalidad, total, creado_en, mesas(nombre), pedido_items(producto_id, cantidad, precio_unitario, costo_unitario), comandas(area, estado, hora_creada, hora_preparacion, hora_listo)")
        .eq("es_muestra", false)
        .order("numero"),
      this.db.from("recomendaciones_ia").select("id, estado, nota_admin, datos").order("id", { ascending: false }).limit(20),
    ]);

    const sup = unwrap(supplies) as { id: string; costo_unitario: number; stock: number }[];
    const prod = unwrap(products) as { id: string; precio_venta: number }[];
    const hist = unwrap(history) as { insumo_id: string; precio_unitario: number; fecha: string }[];
    const ord = (unwrap(orders) as unknown as OrderRow[]).map(toOrder);
    const rec = unwrap(recs) as { id: number; estado: string; nota_admin: string | null; datos: Recommendation }[];

    const last: Record<string, number> = {};
    const initial = Object.fromEntries(catalog.supplies.map((s) => [s.id, s.unit_cost_bs]));
    const priceLog: PriceChange[] = hist.map((h) => {
      const from = last[h.insumo_id] ?? initial[h.insumo_id];
      last[h.insumo_id] = Number(h.precio_unitario);
      return { supply_id: h.insumo_id, from_bs: from, to_bs: Number(h.precio_unitario), at: h.fecha };
    });

    const status = { pendiente: "pending", aprobada: "approved", rechazada: "rejected" } as const;
    const state: AppState = {
      version: 0,
      prices: Object.fromEntries(sup.map((s) => [s.id, Number(s.costo_unitario)])),
      stock: Object.fromEntries(sup.map((s) => [s.id, Number(s.stock)])),
      menuPrices: Object.fromEntries(prod.map((p) => [p.id, Number(p.precio_venta)])),
      priceLog,
      orders: ord,
      nextOrderNumber: (ord.at(-1) ? Number(ord.at(-1)!.id.slice(4)) : 100) + 1,
      recommendations: rec.map((r) => ({
        ...r.datos,
        id: `REC-${r.id}`,
        status: status[r.estado as keyof typeof status],
        note: r.nota_admin ?? undefined,
      })),
    };
    // Screens re-render only when the version changes: derive it from the content.
    state.version = parseInt(createHash("sha1").update(JSON.stringify(state)).digest("hex").slice(0, 12), 16);
    return state;
  }

  async placeOrder(items: OrderItem[], mode: OrderMode) {
    let table: number | null = null;
    if (mode !== TAKEAWAY) {
      const row = unwrap(await this.db.from("mesas").select("id").eq("nombre", mode).maybeSingle()) as { id: number } | null;
      if (!row) throw new DomainError(`No existe "${mode}"`);
      table = row.id;
    }
    const created = unwrap(
      await this.db.rpc("crear_pedido", {
        p_mesa: table,
        p_modalidad: mode === TAKEAWAY ? TAKEAWAY : "Mesa",
        p_items: items.map((i) => ({ producto_id: i.product_id, cantidad: i.qty })),
      }),
    ) as { numero: number };
    return (await this.read()).orders.find((o) => o.id === `PED-${created.numero}`)!;
  }

  async advanceTicket(orderId: string, area: Area, from?: TicketStatus) {
    const row = unwrap(
      await this.db.from("comandas").select("id, pedidos!inner(numero)").eq("area", area).eq("pedidos.numero", Number(orderId.replace("PED-", ""))).maybeSingle(),
    ) as { id: number } | null;
    if (!row) throw new DomainError("Comanda no encontrada");
    unwrap(await this.db.rpc("avanzar_comanda", { p_id: row.id, p_estado_actual: from ?? null }));
  }

  async updatePrice(supplyId: string, unitPrice: number) {
    unwrap(await this.db.rpc("actualizar_precio_insumo", { p_insumo: supplyId, p_precio: unitPrice }));
  }

  async addRecommendation(rec: Recommendation) {
    const plan = rec.ai;
    unwrap(
      await this.db.from("recomendaciones_ia").insert({
        tipo: "compras_precios",
        texto_ia: plan?.summary ?? rec.error ?? "Sin respuesta de la IA",
        regla_tradicional: rec.rule.plan.summary,
        justificacion: (plan ?? rec.rule.plan).purchases.map((p) => `${p.supply_id}: ${p.reason}`).join("\n"),
        fuente: rec.source === "claude" ? "ia" : "respaldo",
        datos: rec,
      }),
    );
  }

  async reviewRecommendation(id: string, decision: Decision, note: string) {
    unwrap(
      await this.db.rpc("revisar_recomendacion", {
        p_id: Number(id.replace("REC-", "")),
        p_estado: decision === "approved" ? "aprobada" : "rechazada",
        p_nota: note,
      }),
    );
  }

  async reset() {
    unwrap(await this.db.rpc("reiniciar_demo"));
  }
}

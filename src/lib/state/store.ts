// Persistence boundary. Without Supabase the app keeps state in memory (offline demo).
// With Supabase, the business rules run in the database (supabase/sql/01_nucleo.sql).
import type { Recommendation } from "../ai/types";
import type { Area, OrderItem, OrderMode, TicketStatus } from "../domain/types";
import {
  addRecommendation,
  advanceTicket,
  createInitialState,
  placeOrder,
  reviewRecommendation,
  updateSupplyPrice,
  type AppState,
  type Order,
} from "./state";
import { supabaseConfigured } from "./supabase-config";
import { SupabaseStore } from "./supabase-store";

export type Decision = "approved" | "rejected";

export interface Store {
  read(): Promise<AppState>;
  placeOrder(items: OrderItem[], mode: OrderMode): Promise<Order>;
  advanceTicket(orderId: string, area: Area, from?: TicketStatus): Promise<void>;
  updatePrice(supplyId: string, unitPrice: number): Promise<void>;
  addRecommendation(rec: Recommendation): Promise<void>;
  reviewRecommendation(id: string, decision: Decision, note: string): Promise<void>;
  reset(): Promise<void>;
}

const now = () => new Date().toISOString();

export class MemoryStore implements Store {
  private state = createInitialState();

  // Each transition is synchronous, so concurrent requests cannot interleave.
  private apply(fn: (s: AppState) => AppState) {
    this.state = fn(this.state);
  }

  async read() {
    return this.state;
  }

  async placeOrder(items: OrderItem[], mode: OrderMode) {
    const r = placeOrder(this.state, items, mode, now());
    this.state = r.state;
    return r.order;
  }

  async advanceTicket(orderId: string, area: Area, from?: TicketStatus) {
    this.apply((s) => advanceTicket(s, orderId, area, now(), from));
  }

  async updatePrice(supplyId: string, unitPrice: number) {
    this.apply((s) => updateSupplyPrice(s, supplyId, unitPrice, now()));
  }

  async addRecommendation(rec: Recommendation) {
    this.apply((s) => addRecommendation(s, rec));
  }

  async reviewRecommendation(id: string, decision: Decision, note: string) {
    this.apply((s) => reviewRecommendation(s, id, decision, now(), note));
  }

  async reset() {
    // Keep the version increasing so polling clients notice the reset.
    this.apply((s) => ({ ...createInitialState(), version: s.version + 1 }));
  }
}

// Survives Next.js hot reloads in development.
const g = globalThis as unknown as { __silpancheriaStore?: Store };

export function getStore(): Store {
  return (g.__silpancheriaStore ??= supabaseConfigured() ? new SupabaseStore() : new MemoryStore());
}

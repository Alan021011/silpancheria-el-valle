"use client";
// The cart survives reloads and short connection drops. It stays on the phone.
import { useCallback, useState } from "react";

interface Saved {
  cart: Record<string, number>;
  notes: string;
}

const EMPTY: Saved = { cart: {}, notes: "" };

function load(key: string): Saved {
  if (typeof window === "undefined") return EMPTY;
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "") as Saved;
    return v && typeof v.cart === "object" ? { cart: v.cart, notes: String(v.notes ?? "") } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function useCart(table: number) {
  const key = `cart:${table}`;
  // Nothing from the cart is rendered until the visit loads, so reading here is safe.
  const [saved, setSaved] = useState<Saved>(() => load(key));

  const update = useCallback(
    (fn: (s: Saved) => Saved) =>
      setSaved((s) => {
        const next = fn(s);
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      }),
    [key],
  );

  const setCart = useCallback(
    (v: Record<string, number> | ((c: Record<string, number>) => Record<string, number>)) =>
      update((s) => ({ ...s, cart: typeof v === "function" ? v(s.cart) : v })),
    [update],
  );
  const setNotes = useCallback((notes: string) => update((s) => ({ ...s, notes })), [update]);
  const clearCart = useCallback(() => update(() => EMPTY), [update]);

  return { cart: saved.cart, notes: saved.notes, setCart, setNotes, clearCart };
}
